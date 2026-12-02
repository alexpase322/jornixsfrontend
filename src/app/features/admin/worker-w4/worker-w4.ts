import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AdminService } from '../../../core/services/admin';
import { PayrollService } from '../../../core/services/payroll';
import { NotificationService } from '../../../core/services/notification';
import { Worker } from '../../../core/models/admin.models';
import { W4FieldsComponent, buildW4Form, patchW4Form, w4FromForm } from '../../../shared/w4-fields/w4-fields';
import { apiErrorMessage } from '../../../shared/utils/download';

/** The administrator types in (or corrects) the Form W-4 an employee handed in on paper. */
@Component({
  selector: 'app-worker-w4',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, W4FieldsComponent],
  templateUrl: './worker-w4.html',
})
export class WorkerW4Component implements OnInit {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private adminService = inject(AdminService);
  private payrollService = inject(PayrollService);
  private notifications = inject(NotificationService);

  workerId!: number;
  worker = signal<Worker | null>(null);
  w4Form: FormGroup = buildW4Form(this.fb);
  isSaving = signal(false);

  readonly certificationLabel =
    'I am entering this information from a Form W-4 completed and signed by the employee, and I keep that form in my records.';

  ngOnInit(): void {
    this.workerId = Number(this.route.snapshot.paramMap.get('id'));
    this.adminService.getWorkerById(this.workerId).subscribe(worker => this.worker.set(worker));
    this.payrollService.getWorkerW4(this.workerId).subscribe({
      next: w4 => {
        if (w4) {
          patchW4Form(this.w4Form, w4);
        }
      },
      error: async err => this.notifications.error(await apiErrorMessage(err, 'Could not load the Form W-4.')),
    });
  }

  save(): void {
    if (this.w4Form.invalid) {
      this.w4Form.markAllAsTouched();
      return;
    }
    this.isSaving.set(true);
    this.payrollService.updateWorkerW4(this.workerId, w4FromForm(this.w4Form)).subscribe({
      next: () => {
        this.notifications.success('Form W-4 saved. It applies from the next payroll.');
        this.router.navigate(['/admin/workers', this.workerId, 'edit']);
      },
      error: async err => {
        this.notifications.error(await apiErrorMessage(err, 'Could not save the Form W-4.'));
        this.isSaving.set(false);
      },
    });
  }
}
