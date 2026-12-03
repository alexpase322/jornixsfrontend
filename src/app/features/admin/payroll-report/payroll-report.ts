import { AfterViewInit, Component, ElementRef, Inject, OnDestroy, OnInit, PLATFORM_ID, ViewChild, computed, inject, signal } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminService } from '../../../core/services/admin';
import { Worker, ConsolidatedPayrollReport, DailySummary, DetailedPayrollReport } from '../../../core/models/admin.models';
import { PayAdjustment } from '../../../core/models/payroll.models';
import { WorkLocation } from '../../../core/models/work-location.models';
import { PayrollService } from '../../../core/services/payroll';
import { WorkLocationService } from '../../../core/services/work-location';
import { NotificationService } from '../../../core/services/notification';
import { DatePickerDirective } from '../../../shared/directives/date-picker';
import { apiErrorMessage } from '../../../shared/utils/download';
import { ReportsTabsComponent } from '../reports-tabs';
import flatpickr from 'flatpickr';
import { Instance as FlatpickrInstance } from 'flatpickr/dist/types/instance';

@Component({
  selector: 'app-payroll-report',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DatePickerDirective, ReportsTabsComponent],
  templateUrl: './payroll-report.html',
})
export class PayrollReportComponent implements OnInit, AfterViewInit, OnDestroy {
  reportForm: FormGroup;
  workers = signal<Worker[]>([]);

  consolidatedReport = signal<ConsolidatedPayrollReport | null>(null);
  detailedReport = signal<DetailedPayrollReport | null>(null);

  isLoading = signal<boolean>(false);
  errorMessage = signal<string | null>(null);

  private payrollService = inject(PayrollService);
  private locationService = inject(WorkLocationService);
  private notifications = inject(NotificationService);

  // Workplaces for the filter
  locations = signal<WorkLocation[]>([]);

  // Other income and deductions of 1099 contractors dated inside the report period
  adjustments = signal<PayAdjustment[]>([]);
  adjustmentForm: FormGroup;
  isSavingAdjustment = signal(false);
  adjustmentError = signal<string | null>(null);
  /** Only 1099 contractors take adjustments here; W-2 employees get theirs in the payroll run. */
  contractors = computed(() => this.workers().filter(worker => worker.workerType !== 'EMPLOYEE_W2'));

  @ViewChild('startDateInput') startDateInput?: ElementRef<HTMLInputElement>;
  @ViewChild('endDateInput') endDateInput?: ElementRef<HTMLInputElement>;
  private startPicker?: FlatpickrInstance;
  private endPicker?: FlatpickrInstance;

  constructor(
    private fb: FormBuilder,
    private adminService: AdminService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {
    // Form holds ISO (YYYY-MM-DD) values; flatpickr displays MM/DD/YYYY.
    this.reportForm = this.fb.group({
      reportType: ['CONSOLIDATED', Validators.required],
      workerType: [''],
      workLocationId: [null],
      workerId: [null],
      startDate: ['', Validators.required],
      endDate: ['', Validators.required],
    });

    this.adjustmentForm = this.fb.group({
      workerId: [null, Validators.required],
      date: ['', Validators.required],
      type: ['EARNING', Validators.required],
      description: ['', [Validators.required, Validators.maxLength(100)]],
      amount: [null, [Validators.required, Validators.min(0.01)]],
    });

    this.reportForm.get('reportType')?.valueChanges.subscribe(type => {
      const workerIdControl = this.reportForm.get('workerId');
      if (type === 'DETAILED') {
        workerIdControl?.setValidators(Validators.required);
      } else {
        workerIdControl?.clearValidators();
      }
      workerIdControl?.updateValueAndValidity();
    });
  }

  ngOnInit(): void {
    this.adminService.getWorkers('ALL').subscribe(data => this.workers.set(data));
    this.locationService.getLocations().subscribe({
      next: data => this.locations.set(data),
      error: () => this.locations.set([])
    });
  }

  /** True when the period has other income or deductions, so the extra columns are worth showing. */
  hasAdjustments(report: ConsolidatedPayrollReport): boolean {
    return (report.totalOtherEarnings ?? 0) > 0 || (report.totalDeductions ?? 0) > 0;
  }

  /** "30 min" for the lunch taken off a day; a dash when nothing was. */
  lunchLabel(daily: DailySummary): string {
    return daily.lunchMinutesDeducted > 0 ? `${daily.lunchMinutesDeducted} min` : '--';
  }

  private loadAdjustments(): void {
    const { reportType, workerId, startDate, endDate } = this.reportForm.value;
    if (!startDate || !endDate) return;
    this.payrollService.listAdjustments(startDate, endDate, reportType === 'DETAILED' ? workerId : null).subscribe({
      next: data => this.adjustments.set(data),
      error: () => this.adjustments.set([])
    });
  }

  addAdjustment(): void {
    this.adjustmentError.set(null);
    if (this.adjustmentForm.invalid) {
      this.adjustmentForm.markAllAsTouched();
      return;
    }
    const value = this.adjustmentForm.value;
    this.isSavingAdjustment.set(true);
    this.payrollService.createAdjustment({
      workerId: Number(value.workerId),
      date: value.date,
      type: value.type,
      description: value.description.trim(),
      amount: Number(value.amount),
    }).subscribe({
      next: () => {
        this.isSavingAdjustment.set(false);
        this.adjustmentForm.patchValue({ description: '', amount: null });
        this.adjustmentForm.markAsUntouched();
        this.notifications.success('Saved. The report was updated.');
        this.generateReport();
      },
      error: async err => {
        this.isSavingAdjustment.set(false);
        this.adjustmentError.set(await apiErrorMessage(err, 'Could not save. Please try again.'));
      }
    });
  }

  removeAdjustment(adjustment: PayAdjustment): void {
    if (!adjustment.id) return;
    this.payrollService.deleteAdjustment(adjustment.id).subscribe({
      next: () => {
        this.notifications.success('Removed. The report was updated.');
        this.generateReport();
      },
      error: async err => this.adjustmentError.set(await apiErrorMessage(err, 'Could not remove it. Please try again.'))
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.initFlatpickr('startDate', this.startDateInput);
    this.initFlatpickr('endDate', this.endDateInput);
  }

  ngOnDestroy(): void {
    this.startPicker?.destroy();
    this.endPicker?.destroy();
  }

  private initFlatpickr(controlName: 'startDate' | 'endDate', el?: ElementRef<HTMLInputElement>): void {
    if (!el) return;
    const instance = flatpickr(el.nativeElement, {
      dateFormat: 'm/d/Y',          // visible format MM/DD/YYYY
      altInput: false,
      allowInput: true,
      onChange: (selectedDates) => {
        const d = selectedDates[0];
        const iso = d
          ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
          : '';
        this.reportForm.get(controlName)?.setValue(iso);
      }
    });
    if (controlName === 'startDate') this.startPicker = instance;
    else this.endPicker = instance;
  }

  // Backend stores LocalTime as UTC on a UTC server. We reinterpret as UTC
  // using the log's actual date so DST is applied correctly, then format in
  // the device's local timezone.
  private readonly localTimeFormatter = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  formatEventTime(value: string | null | undefined, referenceDate?: string | null): string {
    if (!value) return '--:--';
    const m = value.match(/^(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
    if (!m) return '--:--';
    const [, hh, mm, ss] = m;

    // Use the log's actual date so DST rules are applied correctly.
    let year = 1970, month = 0, day = 1;
    if (referenceDate) {
      const dm = referenceDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (dm) {
        year = parseInt(dm[1], 10);
        month = parseInt(dm[2], 10) - 1;
        day = parseInt(dm[3], 10);
      }
    }

    const utcDate = new Date(Date.UTC(
      year, month, day,
      parseInt(hh, 10),
      parseInt(mm, 10),
      ss ? parseInt(ss, 10) : 0
    ));
    return this.localTimeFormatter.format(utcDate);
  }

  // Filename-safe date fragment: YYYY-MM-DD → MM-DD-YYYY
  private dateForFilename(isoDate: string): string {
    if (!isoDate) return '';
    const [y, m, d] = isoDate.split('-');
    return `${m}-${d}-${y}`;
  }

  generateReport(): void {
    if (this.reportForm.invalid) return;
    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { reportType, workerType, workLocationId, workerId, startDate, endDate } = this.reportForm.value;
    const failed = async (err: any) => {
      this.isLoading.set(false);
      this.errorMessage.set(await apiErrorMessage(err, 'The report could not be generated. Please try again.'));
    };

    if (reportType === 'CONSOLIDATED') {
      this.adminService.generateConsolidatedReport(startDate, endDate, workerType || null, workLocationId || null).subscribe({
        next: data => {
          this.detailedReport.set(null);
          this.consolidatedReport.set(data);
          this.isLoading.set(false);
        },
        error: failed
      });
    } else if (reportType === 'DETAILED') {
      this.adminService.generateDetailedReport(workerId, startDate, endDate).subscribe({
        next: data => {
          this.consolidatedReport.set(null);
          this.detailedReport.set(data);
          this.isLoading.set(false);
        },
        error: failed
      });
    }
    // The form to add other income starts on the report's worker and last day
    const patch: { date?: string; workerId?: number } = {};
    if (!this.adjustmentForm.value.date) patch.date = endDate;
    if (reportType === 'DETAILED') patch.workerId = Number(workerId);
    this.adjustmentForm.patchValue(patch);
    this.loadAdjustments();
  }

  downloadPdf(): void {
    if (!this.consolidatedReport() || this.reportForm.invalid) return;
    const { startDate, endDate, workerType, workLocationId } = this.reportForm.value;
    this.adminService.downloadConsolidatedPdf(startDate, endDate, workerType || null, workLocationId || null).subscribe(blob => {
      this.triggerDownload(blob, `payroll-report-${this.dateForFilename(startDate)}-to-${this.dateForFilename(endDate)}.pdf`);
    });
  }

  downloadExcel(): void {
    if (!this.consolidatedReport() || this.reportForm.invalid) return;
    const { startDate, endDate, workerType, workLocationId } = this.reportForm.value;
    this.adminService.downloadConsolidatedExcel(startDate, endDate, workerType || null, workLocationId || null).subscribe(blob => {
      this.triggerDownload(blob, `payroll-report-${this.dateForFilename(startDate)}-to-${this.dateForFilename(endDate)}.xlsx`);
    });
  }

  private triggerDownload(blob: Blob, fileName: string): void {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    a.remove();
  }

  downloadDetailedPdf(): void {
    if (!this.detailedReport() || this.reportForm.invalid) return;
    const { workerId, startDate, endDate } = this.reportForm.value;
    const workerName = this.detailedReport()?.workerName.replace(/\s+/g, '_');
    this.adminService.downloadDetailedPdf(workerId, startDate, endDate).subscribe(blob => {
      this.triggerDownload(blob, `detailed-report-${workerName}-${this.dateForFilename(startDate)}.pdf`);
    });
  }

  downloadDetailedExcel(): void {
    if (!this.detailedReport() || this.reportForm.invalid) return;
    const { workerId, startDate, endDate } = this.reportForm.value;
    const workerName = this.detailedReport()?.workerName.replace(/\s+/g, '_');
    this.adminService.downloadDetailedExcel(workerId, startDate, endDate).subscribe(blob => {
      this.triggerDownload(blob, `detailed-report-${workerName}-${this.dateForFilename(startDate)}.xlsx`);
    });
  }
}
