import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { PayrollService } from '../../../core/services/payroll';
import { WorkLocationService } from '../../../core/services/work-location';
import { WorkLocation } from '../../../core/models/work-location.models';
import { NotificationService } from '../../../core/services/notification';
import {
  PAY_FREQUENCY_LABELS,
  PayFrequency,
  PayrollAdjustment,
  PayrollRun,
  PayrollRunRequest,
  PayrollSettings,
} from '../../../core/models/payroll.models';
import { DatePickerDirective, toIso } from '../../../shared/directives/date-picker';
import { ModalComponent } from '../../../shared/modal/modal';
import { apiErrorMessage } from '../../../shared/utils/download';
import { PayrollTabsComponent } from './payroll-tabs';

/** Calculate a pay period, review it, and finalize it into pay stubs. */
@Component({
  selector: 'app-payroll-run',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, RouterLink, DatePickerDirective, ModalComponent, PayrollTabsComponent],
  templateUrl: './payroll-run.html',
})
export class PayrollRunComponent implements OnInit {
  private fb = inject(FormBuilder);
  private payrollService = inject(PayrollService);
  private notifications = inject(NotificationService);
  private router = inject(Router);
  private locationService = inject(WorkLocationService);

  // Workplaces, to run the payroll of one of them on its own
  locations = signal<WorkLocation[]>([]);

  periodForm: FormGroup = this.fb.group({
    periodStart: ['', Validators.required],
    periodEnd: ['', Validators.required],
    payDate: ['', Validators.required],
    workLocationId: [null],
  });

  settings = signal<PayrollSettings | null>(null);
  preview = signal<PayrollRun | null>(null);
  isLoading = signal(false);
  isFinalizing = signal(false);
  showConfirm = signal(false);
  errorMessage = signal<string | null>(null);

  // Bonus / deduction typed by the administrator, by worker id. Sent with every preview.
  adjustments: Record<number, PayrollAdjustment> = {};
  // Which rows have their adjustment inputs open
  openAdjustments = signal<Record<number, boolean>>({});
  // True when adjustments were typed after the last calculation
  adjustmentsChanged = signal(false);

  readonly frequencyLabels = PAY_FREQUENCY_LABELS;

  ngOnInit(): void {
    this.locationService.getLocations().subscribe({
      next: data => this.locations.set(data),
      error: () => this.locations.set([])
    });
    forkJoin({
      settings: this.payrollService.getSettings(),
      runs: this.payrollService.listRuns(),
    }).subscribe({
      next: ({ settings, runs }) => {
        this.settings.set(settings);
        const period = suggestPeriod(settings.payFrequency, runs[0]?.periodEnd ?? null, new Date());
        // patchValue, not setValue: the workplace keeps whatever the administrator chose
        this.periodForm.patchValue({ ...period, payDate: toIso(new Date()) });
        // A different period makes the calculation on screen stale
        this.periodForm.valueChanges.subscribe(() => this.preview.set(null));
      },
      error: async err => this.errorMessage.set(await apiErrorMessage(err, 'Could not load payroll settings.')),
    });
  }

  calculate(): void {
    if (this.periodForm.invalid) return;
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.payrollService.previewRun(this.buildRequest()).subscribe({
      next: run => {
        this.preview.set(run);
        this.adjustmentsChanged.set(false);
        this.isLoading.set(false);
      },
      error: async err => {
        this.preview.set(null);
        this.errorMessage.set(await apiErrorMessage(err, 'Could not calculate the payroll.'));
        this.isLoading.set(false);
      },
    });
  }

  /** Total of one tax column of the review table. */
  columnTotal(run: PayrollRun, column: 'federal' | 'socialSecurity' | 'medicare'): number {
    return (run.stubs ?? []).reduce((sum, stub) => {
      switch (column) {
        case 'federal': return sum + stub.federalIncomeTax;
        case 'socialSecurity': return sum + stub.socialSecurityTax;
        default: return sum + stub.medicareTax + stub.additionalMedicareTax;
      }
    }, 0);
  }

  toggleAdjustment(workerId: number): void {
    if (!this.adjustments[workerId]) {
      this.adjustments[workerId] = { workerId, otherEarnings: null, otherEarningsDescription: '', otherDeductions: null, otherDeductionsDescription: '' };
    }
    this.openAdjustments.update(open => ({ ...open, [workerId]: !open[workerId] }));
  }

  finalize(): void {
    this.isFinalizing.set(true);
    this.payrollService.finalizeRun(this.buildRequest()).subscribe({
      next: () => {
        this.notifications.success('Payroll finalized. Pay stubs are ready.');
        this.router.navigate(['/admin/payroll/history']);
      },
      error: async err => {
        this.showConfirm.set(false);
        this.isFinalizing.set(false);
        this.errorMessage.set(await apiErrorMessage(err, 'Could not finalize the payroll.'));
      },
    });
  }

  private buildRequest(): PayrollRunRequest {
    const adjustments = Object.values(this.adjustments)
      .map(a => ({
        workerId: a.workerId,
        otherEarnings: positive(a.otherEarnings),
        otherEarningsDescription: a.otherEarningsDescription?.trim() || null,
        otherDeductions: positive(a.otherDeductions),
        otherDeductionsDescription: a.otherDeductionsDescription?.trim() || null,
      }))
      .filter(a => a.otherEarnings !== null || a.otherDeductions !== null);
    return { ...this.periodForm.value, adjustments };
  }
}

function positive(value: number | null | undefined): number | null {
  const n = Number(value);
  return value === null || value === undefined || Number.isNaN(n) || n <= 0 ? null : n;
}

/**
 * The pay period to offer by default: the one right after the last payroll, or the most
 * recent period that has already ended when this is the first payroll.
 */
export function suggestPeriod(frequency: PayFrequency, lastPeriodEnd: string | null, today: Date): { periodStart: string; periodEnd: string } {
  let start: Date;
  if (lastPeriodEnd) {
    const [y, m, d] = lastPeriodEnd.split('-').map(Number);
    start = new Date(y, m - 1, d + 1);
  } else if (frequency === 'WEEKLY' || frequency === 'BIWEEKLY') {
    // Monday of last week (or of two weeks ago): work weeks run Monday to Sunday
    const daysSinceMonday = (today.getDay() + 6) % 7;
    start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - daysSinceMonday - (frequency === 'WEEKLY' ? 7 : 14));
  } else if (frequency === 'SEMIMONTHLY') {
    start = today.getDate() > 15
      ? new Date(today.getFullYear(), today.getMonth(), 1)
      : new Date(today.getFullYear(), today.getMonth() - 1, 16);
  } else {
    start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  }

  let end: Date;
  switch (frequency) {
    case 'WEEKLY':
      end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6);
      break;
    case 'BIWEEKLY':
      end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 13);
      break;
    case 'SEMIMONTHLY':
      end = start.getDate() <= 15
        ? new Date(start.getFullYear(), start.getMonth(), 15)
        : new Date(start.getFullYear(), start.getMonth() + 1, 0);
      break;
    default:
      end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
  }
  return { periodStart: toIso(start), periodEnd: toIso(end) };
}
