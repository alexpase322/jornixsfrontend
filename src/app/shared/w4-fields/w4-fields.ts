import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { W4Data } from '../../core/models/payroll.models';

const SSN_PATTERN = '^(?!000|666)[0-8][0-9]{2}-(?!00)[0-9]{2}-(?!0000)[0-9]{4}$';
const CITY_STATE_ZIP_PATTERN = /^.+,\s*[A-Za-z]{2}\s+\d{5}(-\d{4})?$/;

/** The form controls behind <app-w4-fields>. The parent owns the form and decides when to save. */
export function buildW4Form(fb: FormBuilder): FormGroup {
  return fb.group({
    firstName: ['', Validators.required],
    middleInitial: ['', Validators.maxLength(1)],
    lastName: ['', Validators.required],
    streetAddress: ['', Validators.required],
    cityStateZip: ['', [Validators.required, Validators.pattern(CITY_STATE_ZIP_PATTERN)]],
    ssn: ['', [Validators.required, Validators.pattern(SSN_PATTERN)]],
    filingStatus: ['SINGLE_OR_MFS', Validators.required],
    multipleJobs: [false],
    qualifyingChildrenAmount: [null, Validators.min(0)],
    otherDependentsAmount: [null, Validators.min(0)],
    // Not a line of its own on the form: it is part of the Step 3 total
    otherCredits: [null, Validators.min(0)],
    otherIncome: [null, Validators.min(0)],
    deductions: [null, Validators.min(0)],
    extraWithholding: [null, Validators.min(0)],
    exempt: [false],
    certified: [false, Validators.requiredTrue],
  });
}

export function patchW4Form(form: FormGroup, w4: W4Data): void {
  const children = w4.qualifyingChildrenAmount ?? 0;
  const others = w4.otherDependentsAmount ?? 0;
  const otherCredits = Math.max(0, (w4.dependentsTotal ?? 0) - children - others);
  form.patchValue({
    ...w4,
    middleInitial: w4.middleInitial ?? '',
    otherCredits: otherCredits > 0 ? otherCredits : null,
    certified: false,
  });
}

export function w4FromForm(form: FormGroup): W4Data {
  const v = form.getRawValue();
  const amount = (value: unknown): number | null => {
    const n = Number(value);
    return value === null || value === '' || Number.isNaN(n) || n <= 0 ? null : n;
  };
  const children = amount(v.qualifyingChildrenAmount);
  const others = amount(v.otherDependentsAmount);
  const total = (children ?? 0) + (others ?? 0) + (amount(v.otherCredits) ?? 0);
  return {
    firstName: String(v.firstName).trim(),
    middleInitial: v.middleInitial ? String(v.middleInitial).trim().toUpperCase() : null,
    lastName: String(v.lastName).trim(),
    streetAddress: String(v.streetAddress).trim(),
    cityStateZip: String(v.cityStateZip).trim(),
    ssn: v.ssn,
    filingStatus: v.filingStatus,
    multipleJobs: !!v.multipleJobs,
    qualifyingChildrenAmount: children,
    otherDependentsAmount: others,
    dependentsTotal: total > 0 ? total : null,
    otherIncome: amount(v.otherIncome),
    deductions: amount(v.deductions),
    extraWithholding: amount(v.extraWithholding),
    exempt: !!v.exempt,
  };
}

/** The fields of Form W-4, laid out in the same steps as the paper form. */
@Component({
  selector: 'app-w4-fields',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './w4-fields.html',
})
export class W4FieldsComponent {
  @Input({ required: true }) group!: FormGroup;
  @Input() certificationLabel =
    'Under penalties of perjury, I declare that this certificate, to the best of my knowledge and belief, is true, correct, and complete.';

  get dependentsTotal(): number {
    const v = this.group.value;
    return (Number(v.qualifyingChildrenAmount) || 0) + (Number(v.otherDependentsAmount) || 0) + (Number(v.otherCredits) || 0);
  }

  showError(control: string): boolean {
    const c = this.group.get(control);
    return !!c && c.invalid && (c.touched || c.dirty);
  }

  formatSsn(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 9);
    let formatted = digits;
    if (digits.length > 5) {
      formatted = `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
    } else if (digits.length > 3) {
      formatted = `${digits.slice(0, 3)}-${digits.slice(3)}`;
    }
    input.value = formatted;
    this.group.get('ssn')?.setValue(formatted, { emitEvent: false });
  }
}
