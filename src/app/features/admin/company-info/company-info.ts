import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CompanyService } from '../../../core/services/company';
import { PaymentService } from '../../../core/services/payment';
import { NotificationService } from '../../../core/services/notification';
import { CompanyInfo } from '../../../core/models/company.models';
import { ModalComponent } from '../../../shared/modal/modal';
import { PayrollService } from '../../../core/services/payroll';
import { LunchPolicy, LunchSettings } from '../../../core/models/payroll.models';
import { DatePickerDirective, toIso } from '../../../shared/directives/date-picker';
import { apiErrorMessage } from '../../../shared/utils/download';
import { suggestedTimeZone, timeZoneGroups } from '../../../shared/utils/time-zones';

@Component({
  selector: 'app-company-info',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ModalComponent, DatePickerDirective],
  templateUrl: './company-info.html'
})
export class CompanyInfoComponent implements OnInit {
  private fb = inject(FormBuilder);
  private companyService = inject(CompanyService);
  private paymentService = inject(PaymentService);
  private notificationService = inject(NotificationService);
  private payrollService = inject(PayrollService);

  // Lunch rule: minutes taken off each work day, from a start date on
  lunchForm: FormGroup;
  lunchSettings = signal<LunchSettings | null>(null);
  isSavingLunch = signal(false);
  lunchError = signal<string | null>(null);
  readonly today = toIso(new Date());

  // Time zone that decides the day and week of each shift
  timeZone = new FormControl(suggestedTimeZone(), { nonNullable: true });
  savedTimeZone = signal<string | null>(null);
  timeZoneGroups = signal(timeZoneGroups());
  isTimeZoneLoaded = signal(false);
  isSavingTimeZone = signal(false);
  timeZoneError = signal<string | null>(null);

  companyForm: FormGroup;
  companyInfo = signal<CompanyInfo | null>(null);
  isLoading = signal(true);
  isSaving = signal(false);
  isUploadingLogo = signal(false);
  isLoadingPortal = signal(false);
  isCanceling = signal(false);
  showCancelModal = signal(false);

  constructor() {
    this.companyForm = this.fb.group({
      companyName: ['', Validators.required],
      address: [''],
      phoneNumber: ['']
    });
    this.lunchForm = this.fb.group({
      lunchMinutes: [30, [Validators.required, Validators.min(0), Validators.max(240)]],
      minShiftHours: [6, [Validators.required, Validators.min(0), Validators.max(24)]],
      effectiveFrom: [this.today, Validators.required],
    });
  }

  ngOnInit(): void {
    this.loadCompanyInfo();
    this.payrollService.getLunchSettings().subscribe({
      next: settings => this.applyLunchSettings(settings),
      error: () => this.lunchSettings.set({ current: null, history: [] })
    });
    this.companyService.getTimeZone().subscribe({
      next: ({ timeZone }) => this.applyTimeZone(timeZone),
      error: async err => this.timeZoneError.set(await apiErrorMessage(err, 'The time zone could not be loaded.'))
    });
  }

  private applyTimeZone(timeZone: string | null): void {
    this.savedTimeZone.set(timeZone);
    this.timeZoneGroups.set(timeZoneGroups(timeZone));
    if (timeZone) {
      this.timeZone.setValue(timeZone);
    }
    this.isTimeZoneLoaded.set(true);
  }

  saveTimeZone(): void {
    this.timeZoneError.set(null);
    this.isSavingTimeZone.set(true);
    this.companyService.setTimeZone(this.timeZone.value).subscribe({
      next: ({ timeZone }) => {
        this.applyTimeZone(timeZone);
        this.isSavingTimeZone.set(false);
        this.notificationService.success('Time zone saved');
      },
      error: async err => {
        this.isSavingTimeZone.set(false);
        this.timeZoneError.set(await apiErrorMessage(err, 'The time zone could not be saved. Please try again.'));
      }
    });
  }

  private applyLunchSettings(settings: LunchSettings): void {
    this.lunchSettings.set(settings);
    this.lunchForm.patchValue({
      lunchMinutes: settings.current?.lunchMinutes ?? 30,
      minShiftHours: settings.current?.minShiftHours ?? 6,
      effectiveFrom: this.today,
    });
  }

  /** True when the start date chosen is before today, so days already worked change. */
  lunchStartsInThePast(): boolean {
    const start = this.lunchForm.get('effectiveFrom')?.value;
    return !!start && start < this.today;
  }

  /** "30 minutes on work days of 6 hours or more", or that nothing is taken off automatically. */
  describeLunch(policy: LunchPolicy): string {
    if (!policy.lunchMinutes) {
      return 'No automatic deduction: only the lunch each worker punches is taken off.';
    }
    const days = Number(policy.minShiftHours) > 0
      ? `work days of ${Number(policy.minShiftHours)} hours or more`
      : 'every work day';
    return `${policy.lunchMinutes} minutes are taken off ${days}, or the lunch the worker punched when it was longer.`;
  }

  saveLunchPolicy(): void {
    this.lunchError.set(null);
    if (this.lunchForm.invalid) {
      this.lunchForm.markAllAsTouched();
      return;
    }
    const value = this.lunchForm.value;
    this.isSavingLunch.set(true);
    this.payrollService.setLunchPolicy({
      lunchMinutes: Number(value.lunchMinutes),
      minShiftHours: Number(value.minShiftHours),
      effectiveFrom: value.effectiveFrom,
    }).subscribe({
      next: settings => {
        this.applyLunchSettings(settings);
        this.isSavingLunch.set(false);
        this.notificationService.success('Lunch rule saved');
      },
      error: async err => {
        this.isSavingLunch.set(false);
        this.lunchError.set(await apiErrorMessage(err, 'The lunch rule could not be saved. Please try again.'));
      }
    });
  }

  private loadCompanyInfo(): void {
    this.isLoading.set(true);
    this.companyService.getCompanyInfo().subscribe({
      next: info => {
        this.companyInfo.set(info);
        this.companyForm.patchValue({
          companyName: info.companyName,
          address: info.address,
          phoneNumber: info.phoneNumber
        });
        this.isLoading.set(false);
      },
      error: () => {
        this.notificationService.error('Error loading company info');
        this.isLoading.set(false);
      }
    });
  }

  onSave(): void {
    if (this.companyForm.invalid) return;
    this.isSaving.set(true);
    this.companyService.updateCompanyInfo(this.companyForm.value).subscribe({
      next: info => {
        this.companyInfo.set(info);
        this.notificationService.success('Company info updated');
        this.isSaving.set(false);
      },
      error: err => {
        this.notificationService.error(err.error?.message || 'Error updating company');
        this.isSaving.set(false);
      }
    });
  }

  async onLogoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    const file = input.files[0];

    if (!file.type.startsWith('image/')) {
      this.notificationService.error('Only image files are allowed');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      this.notificationService.error('Image must be smaller than 5MB');
      return;
    }

    this.isUploadingLogo.set(true);
    this.companyService.uploadLogo(file).subscribe({
      next: response => {
        this.companyInfo.update(info => info ? { ...info, logoUrl: response.logoUrl } : info);
        this.notificationService.success('Logo updated successfully');
        this.isUploadingLogo.set(false);
      },
      error: err => {
        this.notificationService.error(err.error?.message || 'Error uploading logo');
        this.isUploadingLogo.set(false);
      }
    });

    // Clear input so same file can be selected again
    input.value = '';
  }

  manageBilling(): void {
    this.isLoadingPortal.set(true);
    this.paymentService.createPortalSession().subscribe({
      next: response => {
        window.location.href = response.url;
      },
      error: err => {
        this.notificationService.error(err.error?.message || 'Error opening billing portal');
        this.isLoadingPortal.set(false);
      }
    });
  }

  openCancelModal(): void {
    this.showCancelModal.set(true);
  }

  closeCancelModal(): void {
    this.showCancelModal.set(false);
  }

  confirmCancelSubscription(): void {
    this.isCanceling.set(true);
    this.paymentService.cancelSubscription().subscribe({
      next: () => {
        this.notificationService.success('Subscription canceled. Will remain active until the end of the billing period.');
        this.showCancelModal.set(false);
        this.isCanceling.set(false);
        this.loadCompanyInfo();
      },
      error: err => {
        this.notificationService.error(err.error?.message || 'Error canceling subscription');
        this.isCanceling.set(false);
      }
    });
  }

  getStatusBadgeClass(status: string | null): string {
    switch (status) {
      case 'ACTIVE':
        return 'ui-badge-success';
      case 'TRIALING':
        return 'ui-badge-info';
      case 'PAST_DUE':
        return 'ui-badge-warning';
      case 'CANCELED':
        return 'ui-badge-danger';
      default:
        return 'ui-badge-neutral';
    }
  }
}
