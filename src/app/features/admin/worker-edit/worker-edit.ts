import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { AdminService } from '../../../core/services/admin';
import { WorkLocationService } from '../../../core/services/work-location';
import { WorkLocation } from '../../../core/models/work-location.models'; // <-- Importar
import { Worker } from '../../../core/models/admin.models';
import { PayrollService } from '../../../core/services/payroll';
import { NotificationService } from '../../../core/services/notification';
import { apiErrorMessage, saveBlob } from '../../../shared/utils/download';

@Component({
  selector: 'app-worker-edit',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './worker-edit.html',
})
export class WorkerEditComponent implements OnInit {
  editForm: FormGroup;
  workerId!: number;
  locations = signal<WorkLocation[]>([]); // <-- Signal para las ubicaciones
  // The worker as saved in the database (the form may hold unsaved changes)
  worker = signal<Worker | null>(null);

  constructor(
    private fb: FormBuilder,
    private adminService: AdminService,
    private route: ActivatedRoute,
    private router: Router,
    private locationService: WorkLocationService, // <-- Inyectar servicio
    private payrollService: PayrollService,
    private notifications: NotificationService
  ) {
    this.editForm = this.fb.group({
      fullName: ['', Validators.required],
      hourlyRate: ['', [Validators.required, Validators.min(0)]],
      workerType: ['CONTRACTOR_1099', Validators.required],
      active: [true],
      workLocationId: [null] // <-- Nuevo control
    });
  }

  ngOnInit(): void {
    this.locationService.getLocations().subscribe(data => {
      this.locations.set(data);
    });

    this.workerId = Number(this.route.snapshot.paramMap.get('id'));
    if (this.workerId) {
      this.adminService.getWorkerById(this.workerId).subscribe(worker => {
        this.worker.set(worker);
        // El 'patchValue' asignará el workLocationId si existe
        this.editForm.patchValue(worker);
      });
    }
  }

  saveChanges(): void {
    if (this.editForm.valid) {
      this.adminService.updateWorker(this.workerId, this.editForm.value).subscribe(() => {
        this.router.navigate(['/admin/workers']);
      });
    }
  }

  downloadW4(): void {
    this.payrollService.downloadWorkerW4(this.workerId).subscribe({
      next: blob => saveBlob(blob, `form-w4-${(this.worker()?.fullName || 'employee').replace(/\s+/g, '_')}.pdf`),
      error: async err => this.notifications.error(await apiErrorMessage(err, 'Could not download the Form W-4.'))
    });
  }
}
