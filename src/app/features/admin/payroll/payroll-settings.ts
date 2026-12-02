import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { PayrollService } from '../../../core/services/payroll';
import { NotificationService } from '../../../core/services/notification';
import { NO_INCOME_TAX_STATES, PAY_FREQUENCY_LABELS, PayFrequency } from '../../../core/models/payroll.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { PayrollTabsComponent } from './payroll-tabs';

/** Company-wide W-2 payroll configuration. */
@Component({
  selector: 'app-payroll-settings',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, PayrollTabsComponent],
  templateUrl: './payroll-settings.html',
})
export class PayrollSettingsComponent implements OnInit {
  private fb = inject(FormBuilder);
  private payrollService = inject(PayrollService);
  private notifications = inject(NotificationService);

  settingsForm: FormGroup = this.fb.group({
    payFrequency: ['WEEKLY', Validators.required],
    stateCode: ['', Validators.pattern(/^[A-Za-z]{2}$/)],
    stateEmployerId: [''],
    sutaRate: [null, [Validators.min(0), Validators.max(20)]],
    sutaWageBase: [null, Validators.min(0)],
  });

  isLoading = signal(true);
  isSaving = signal(false);
  taxTablesYear = signal<number | null>(null);

  readonly frequencies = Object.keys(PAY_FREQUENCY_LABELS) as PayFrequency[];
  readonly frequencyLabels = PAY_FREQUENCY_LABELS;
  readonly noIncomeTaxStates = NO_INCOME_TAX_STATES;

  /** True when a state was typed that does have a state income tax, which Jornixs does not calculate. */
  get stateHasIncomeTax(): boolean {
    const state = String(this.settingsForm.get('stateCode')?.value || '').toUpperCase();
    return state.length === 2 && !this.noIncomeTaxStates.includes(state);
  }

  ngOnInit(): void {
    this.payrollService.getSettings().subscribe({
      next: settings => {
        this.settingsForm.patchValue({ ...settings, stateCode: settings.stateCode ?? '', stateEmployerId: settings.stateEmployerId ?? '' });
        this.taxTablesYear.set(settings.taxTablesYear ?? null);
        this.isLoading.set(false);
      },
      error: async err => {
        this.notifications.error(await apiErrorMessage(err, 'Could not load payroll settings.'));
        this.isLoading.set(false);
      },
    });
  }

  save(): void {
    if (this.settingsForm.invalid) return;
    this.isSaving.set(true);
    const value = this.settingsForm.value;
    this.payrollService.updateSettings({
      payFrequency: value.payFrequency,
      stateCode: value.stateCode ? String(value.stateCode).toUpperCase() : null,
      stateEmployerId: value.stateEmployerId || null,
      sutaRate: value.sutaRate === '' ? null : value.sutaRate,
      sutaWageBase: value.sutaWageBase === '' ? null : value.sutaWageBase,
    }).subscribe({
      next: saved => {
        this.settingsForm.patchValue({ ...saved, stateCode: saved.stateCode ?? '', stateEmployerId: saved.stateEmployerId ?? '' });
        this.notifications.success('Payroll settings saved.');
        this.isSaving.set(false);
      },
      error: async err => {
        this.notifications.error(await apiErrorMessage(err, 'Could not save payroll settings.'));
        this.isSaving.set(false);
      },
    });
  }
}
