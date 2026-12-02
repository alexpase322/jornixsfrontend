import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { PayrollService } from '../../../core/services/payroll';
import { NotificationService } from '../../../core/services/notification';
import { W4FieldsComponent, buildW4Form, patchW4Form, w4FromForm } from '../../../shared/w4-fields/w4-fields';
import { apiErrorMessage, saveBlob } from '../../../shared/utils/download';

/** A W-2 employee reviews, updates and downloads their own Form W-4. */
@Component({
  selector: 'app-my-w4',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, W4FieldsComponent],
  templateUrl: './my-w4.html',
})
export class MyW4Component implements OnInit {
  private fb = inject(FormBuilder);
  private payrollService = inject(PayrollService);
  private notifications = inject(NotificationService);

  w4Form: FormGroup = buildW4Form(this.fb);
  hasW4 = signal(false);
  signedDate = signal<string | null>(null);
  isSaving = signal(false);
  errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.payrollService.getMyW4().subscribe({
      next: w4 => {
        if (w4) {
          patchW4Form(this.w4Form, w4);
          this.hasW4.set(true);
          this.signedDate.set(w4.signedDate ?? null);
        }
      },
      error: async err => this.errorMessage.set(await apiErrorMessage(err, 'Could not load your Form W-4.')),
    });
  }

  save(): void {
    if (this.w4Form.invalid) {
      this.w4Form.markAllAsTouched();
      return;
    }
    this.isSaving.set(true);
    this.errorMessage.set(null);
    this.payrollService.updateMyW4(w4FromForm(this.w4Form)).subscribe({
      next: saved => {
        this.hasW4.set(true);
        this.signedDate.set(saved.signedDate ?? null);
        this.w4Form.get('certified')?.reset(false);
        this.notifications.success('Form W-4 saved. It applies from your next paycheck.');
        this.isSaving.set(false);
      },
      error: async err => {
        this.errorMessage.set(await apiErrorMessage(err, 'Could not save your Form W-4.'));
        this.isSaving.set(false);
      },
    });
  }

  download(): void {
    this.payrollService.downloadMyW4().subscribe({
      next: blob => saveBlob(blob, 'form-w4.pdf'),
      error: async err => this.notifications.error(await apiErrorMessage(err, 'Could not download your Form W-4.')),
    });
  }
}
