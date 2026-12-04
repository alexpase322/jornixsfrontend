import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { TimeLog } from '../../core/models/timelog.models';
// Importamos los 3 servicios que necesitamos
import { AdminService } from '../../core/services/admin'; 
import { TimeLogService } from '../../core/services/time-log';
import { AuthService } from '../../core/services/auth';
import { apiErrorMessage } from '../utils/download';
import { localInputToUtc, parseUtc, utcToLocalInput } from '../utils/utc-time';

@Component({
  selector: 'app-time-correction-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './time-correction-modal.html',
})
export class TimeCorrectionModalComponent implements OnInit {
  // Inyectamos los servicios
  private authService = inject(AuthService);
  private adminService = inject(AdminService);
  private timeLogService = inject(TimeLogService);
  
  public userRole = this.authService.userRole;

  @Input() workerId: number | undefined;
  @Input( { required: true }) logToEdit: TimeLog | null = null;
  @Input() dateForNewLog: string | null = null;

  @Output() close = new EventEmitter<void>();
  @Output() save = new EventEmitter<void>();

  correctionForm: FormGroup;
  isEditMode = false;
  isSaving = signal(false);
  errorMessage = signal<string | null>(null);
  // Times are entered in the device's time zone and sent in UTC
  readonly deviceTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  // Values stay as backend enum (Spanish), only the label is translated for display.
  eventTypeOptions = [
    { value: 'INGRESO', label: 'Clock In' },
    { value: 'INICIO_ALMUERZO', label: 'Lunch Start' },
    { value: 'FINAL_ALMUERZO', label: 'Lunch End' },
    { value: 'SALIDA', label: 'Clock Out' }
  ];

  constructor(private fb: FormBuilder) {
    this.correctionForm = this.fb.group({
      eventType: ['', Validators.required],
      timestamp: ['', Validators.required]
    });
  }

  ngOnInit(): void {
    if (this.logToEdit) {
      this.isEditMode = true;
      this.correctionForm.patchValue({
        eventType: this.logToEdit.eventType,
        timestamp: utcToLocalInput(this.logToEdit.timestamp)
      });
    } else if (this.dateForNewLog) {
      this.isEditMode = false;
      this.correctionForm.get('timestamp')?.setValue(`${this.dateForNewLog}T12:00`);
    }
  }

  onSave(): void {
    if (this.correctionForm.invalid || this.isSaving()) return;

    const correction = {
      eventType: this.correctionForm.value.eventType,
      timestamp: this.utcTimestamp(),
      // Si estamos en modo edición, enviamos el ID. Si no, enviamos null.
      timeLogIdToEdit: this.isEditMode ? this.logToEdit?.id : null
    };

    if (this.userRole() === 'ROLE_ADMINISTRADOR') {
      if (!this.workerId) {
        console.error("Error: A worker ID is required for administrator correction.");
        return;
      }
      // Construye la petición para el endpoint del administrador
      this.send(this.adminService.correctTimeLog({ workerId: this.workerId, ...correction }));
    } else if (this.userRole() === 'ROLE_TRABAJADOR') {
      this.send(this.timeLogService.correctWorkerTimeLog(correction));
    }
  }

  private send(request: Observable<TimeLog>): void {
    this.isSaving.set(true);
    this.errorMessage.set(null);
    request.subscribe({
      next: () => {
        this.isSaving.set(false);
        this.save.emit();
      },
      error: async err => {
        this.isSaving.set(false);
        this.errorMessage.set(await apiErrorMessage(err, 'The record could not be saved. Please try again.'));
      }
    });
  }

  /** The field has no seconds: a time left untouched keeps the seconds it had. */
  private utcTimestamp(): string {
    const value: string = this.correctionForm.value.timestamp;
    if (this.isEditMode && this.logToEdit && value === utcToLocalInput(this.logToEdit.timestamp)) {
      return parseUtc(this.logToEdit.timestamp).toISOString().slice(0, 19);
    }
    return localInputToUtc(value);
  }
}
