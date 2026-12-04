import { Component, OnInit, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { TimesheetService } from '../../core/services/timesheet'; 
import { TimesheetSummary } from '../../core/models/timesheet.models';
import { AuthService } from '../../core/services/auth'; 
import { AdminService } from '../../core/services/admin'; 
import { Worker } from '../../core/models/admin.models';

@Component({
  selector: 'app-timesheet-history',
  standalone: true,
  imports: [CommonModule, RouterModule, ReactiveFormsModule],
  templateUrl: './timesheet-history.html',
})
export class TimesheetHistoryComponent implements OnInit {
  private authService = inject(AuthService);
  public userRole = this.authService.userRole;

  filterForm: FormGroup;
  timesheets = signal<TimesheetSummary[]>([]);
  workers = signal<Worker[]>([]); // Para el filtro del admin
  errorMessage = signal<string | null>(null);

  statuses = ['OPEN', 'SUBMITTED', 'APPROVED', 'REJECTED'];

  constructor(
    private fb: FormBuilder,
    private timesheetService: TimesheetService,
    private adminService: AdminService
  ) {
    this.filterForm = this.fb.group({
      workerId: [null],
      status: ['']
    });
  }

  ngOnInit(): void {
    if (this.userRole() === 'ROLE_ADMINISTRADOR') {
      this.adminService.getWorkers('ALL').subscribe(data => this.workers.set(data));
    }
    this.loadTimesheets();

    this.filterForm.valueChanges.subscribe(() => this.loadTimesheets());
  }

  loadTimesheets(): void {
    const { status, workerId } = this.filterForm.value;
    this.timesheetService.getFilteredTimesheets(status || undefined, workerId || undefined)
      .subscribe(data => this.timesheets.set(data));
  }

  /** An open week that can still be sent, e.g. last week after its Sunday night shift. */
  canSubmit(ts: TimesheetSummary): boolean {
    return this.userRole() === 'ROLE_TRABAJADOR' && ts.status === 'OPEN';
  }

  submit(ts: TimesheetSummary): void {
    if (confirm('Are you sure you want to submit your hours for this week? Once submitted, you will not be able to modify them.')) {
      this.errorMessage.set(null);
      this.timesheetService.submitWeek(ts.workWeekId).subscribe({
        next: () => this.loadTimesheets(),
        error: err => this.errorMessage.set(this.messageOf(err)),
      });
    }
  }

  // The endpoint answers plain text, so a JSON error body arrives as a string
  private messageOf(err: any): string {
    const fallback = 'Error submitting timesheet.';
    try {
      return (typeof err?.error === 'string' ? JSON.parse(err.error) : err?.error)?.message || fallback;
    } catch {
      return fallback;
    }
  }

  resubmit(timesheetId: number): void {
    if (confirm('Are you sure you want to reopen this timesheet for editing?')) {
      this.timesheetService.resubmitTimesheet(timesheetId).subscribe(() => this.loadTimesheets());
    }
  }
}