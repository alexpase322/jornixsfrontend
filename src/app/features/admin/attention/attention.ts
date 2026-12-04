import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AdminService } from '../../../core/services/admin';
import { NotificationService } from '../../../core/services/notification';
import { TimeAlert } from '../../../core/models/admin.models';
import { toIso } from '../../../shared/directives/date-picker';
import { apiErrorMessage } from '../../../shared/utils/download';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';

const ALERT_LABELS: Record<string, string> = {
  MISSING_CLOCK_OUT: 'No clock-out',
  MISSING_CLOCK_IN: 'No clock-in',
  MISSING_LUNCH_END: 'Did not scan back from lunch',
  OUTSIDE_AREA: 'Scanned outside the workplace area',
  NO_LOCATION: 'Scanned without location',
  OTHER_WORKPLACE: 'Scanned at another workplace',
  LOCKED_WEEK: 'Clocked in on a week already sent',
  SHARED_PHONE: 'Phone used by more than one worker',
  WORKER_EDIT: 'Worker corrected their own time',
};

/** Time records an administrator should review before payroll. */
@Component({
  selector: 'app-attention',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './attention.html',
})
export class AttentionComponent implements OnInit {
  private adminService = inject(AdminService);
  private notifications = inject(NotificationService);

  alerts = signal<TimeAlert[]>([]);
  isLoading = signal(true);
  loadError = signal<string | null>(null);
  resolvingId = signal<number | null>(null);

  readonly formatDateTime = formatUtcDateTime;

  ngOnInit(): void {
    this.adminService.getTimeAlerts().subscribe({
      next: alerts => {
        this.alerts.set(alerts ?? []);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the list.'));
      }
    });
  }

  label(type: string): string {
    return ALERT_LABELS[type] ?? type.replaceAll('_', ' ').toLowerCase();
  }

  resolve(alert: TimeAlert): void {
    const id = alert.id;
    if (id === null || this.resolvingId() !== null) return;
    this.resolvingId.set(id);
    this.adminService.resolveTimeAlert(id).subscribe({
      next: () => {
        this.resolvingId.set(null);
        this.alerts.update(list => list.filter(item => item.id !== id));
      },
      error: async err => {
        this.resolvingId.set(null);
        this.notifications.error(await apiErrorMessage(err, 'Could not resolve it. Please try again.'));
      }
    });
  }

  /** The Monday to Sunday week of the alert, for the detailed report. */
  weekOf(alert: TimeAlert): { startDate: string; endDate: string } | null {
    if (!alert.date) {
      return null;
    }
    const day = new Date(`${alert.date.slice(0, 10)}T12:00:00`);
    if (Number.isNaN(day.getTime())) {
      return null;
    }
    const start = new Date(day);
    start.setDate(day.getDate() - (day.getDay() + 6) % 7);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return { startDate: toIso(start), endDate: toIso(end) };
  }
}
