import { Component, OnInit, computed, signal, inject } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';

// Services
import { AdminService } from '../../../core/services/admin';
import { AuthService } from '../../../core/services/auth';
import { TimeLogService } from '../../../core/services/time-log';

// Models
import { DetailedPayrollReport, DailySummary } from '../../../core/models/admin.models';
import { TimeLog } from '../../../core/models/timelog.models';

// Shared Components
import { TimeCorrectionModalComponent } from '../../../shared/time-correction-modal/time-correction-modal';

/** One line of the table: at most one record of each type. */
type ShiftRow = Partial<Record<TimeLog['eventType'], TimeLog>>;

const COLUMN_ORDER: TimeLog['eventType'][] = ['INGRESO', 'INICIO_ALMUERZO', 'FINAL_ALMUERZO', 'SALIDA'];

@Component({
  selector: 'app-detailed-report',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    TimeCorrectionModalComponent
  ],
  templateUrl: './detailed-report.html',
})
export class DetailedReportComponent implements OnInit {
  // Inyección de servicios
  private authService = inject(AuthService);
  private adminService = inject(AdminService);
  private timeLogService = inject(TimeLogService);
  private route = inject(ActivatedRoute);
  private location = inject(Location);

  // Señales para manejar el estado
  public userRole = this.authService.userRole;
  public report = signal<DetailedPayrollReport | null>(null);
  public isLoading = signal(false);
  public loadError = signal<string | null>(null);
  public isModalOpen = signal(false);
  public selectedLog = signal<TimeLog | null>(null);
  public dateForNewLog = signal<string | null>(null);
  // A day with two shifts has two rows, so every record can be seen and edited
  public daysByWeek = computed(() => {
    const report = this.report();
    const weeks: { [weekId: string]: { daily: DailySummary; rows: ShiftRow[] }[] } = {};
    for (const [weekId, dailies] of Object.entries(report?.dailySummariesByWeek ?? {})) {
      weeks[weekId] = this.splitDays(dailies, report?.timeLogsByWeek?.[weekId] ?? []);
    }
    return weeks;
  });
  // Backend stores timestamps as UTC (LocalDateTime on a UTC server).
  // Display uses the device's local timezone so DST is applied correctly for each log date.
  private readonly longDateFormatter = new Intl.DateTimeFormat('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric'
  });
  private readonly weekDateFormatter = new Intl.DateTimeFormat('en-US', {
    month: '2-digit',
    day: '2-digit',
    year: 'numeric'
  });
  private readonly dailyDateFormatter = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: '2-digit',
    day: '2-digit'
  });
  private readonly timeFormatter = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });

  constructor() {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(queryParams => {
      let startDate = queryParams['startDate'];
      let endDate = queryParams['endDate'];

      // Fallback: si no se pasan fechas, usar semana actual
      if (!startDate || !endDate) {
        const range = this.getCurrentWeekRange();
        startDate = range.startDate;
        endDate = range.endDate;
      }

      if (this.userRole() === 'ROLE_ADMINISTRADOR') {
        const workerId = this.route.snapshot.params['workerId'];
        if (workerId) this.loadAdminReport(workerId, startDate, endDate);
      } else if (this.userRole() === 'ROLE_TRABAJADOR') {
        this.loadWorkerReport(startDate, endDate);
      }
    });
  }

  private getCurrentWeekRange(): { startDate: string; endDate: string } {
    const today = new Date();
    const dayOfWeek = today.getDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const start = new Date(today);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() + diffToMonday);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return { startDate: fmt(start), endDate: fmt(end) };
  }

  loadAdminReport(workerId: number, startDate: string, endDate: string): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.adminService.generateDetailedReport(workerId, startDate, endDate).subscribe({
      next: data => {
        this.report.set(data);
        this.isLoading.set(false);
      },
      error: err => {
        this.loadError.set(err?.error?.message || 'Error loading the report.');
        this.isLoading.set(false);
      }
    });
  }

  loadWorkerReport(startDate: string, endDate: string): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.timeLogService.getMyDetailedReport(startDate, endDate).subscribe({
      next: data => {
        this.report.set(data);
        this.isLoading.set(false);
      },
      error: err => {
        this.loadError.set(err?.error?.message || 'Error loading the report.');
        this.isLoading.set(false);
      }
    });
  }

  private normalizeTimestamp(value: string): Date {
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (isDateOnly) {
      // Evita desfases de día al convertir fechas sin hora.
      return new Date(`${value}T12:00:00`);
    }

    const hasTimeZone = /(Z|[+-]\d{2}:\d{2})$/i.test(value);
    if (!hasTimeZone && value.includes('T')) {
      return new Date(`${value}Z`);
    }

    return new Date(value);
  }

  private normalizeTimeValue(value: string | null, dateContext?: string | null): Date | null {
    if (!value || typeof value !== 'string') {
      return null;
    }

    // Accepts HH:MM, HH:MM:SS, and HH:MM:SS.xxxxxx (Java LocalTime microseconds).
    // The backend stores time as UTC. We build the Date in UTC using the actual
    // log date (when available) so DST offset is correct for that date in the
    // device's local timezone.
    const timeMatch = value.match(/^(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
    if (timeMatch) {
      const [, hours, minutes, seconds] = timeMatch;
      const base = this.resolveDateBase(dateContext);
      return new Date(Date.UTC(
        base.year,
        base.month,
        base.day,
        parseInt(hours, 10),
        parseInt(minutes, 10),
        seconds ? parseInt(seconds, 10) : 0
      ));
    }

    return this.normalizeTimestamp(value);
  }

  private resolveDateBase(dateContext?: string | null): { year: number; month: number; day: number } {
    if (dateContext) {
      const m = dateContext.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) {
        return { year: parseInt(m[1], 10), month: parseInt(m[2], 10) - 1, day: parseInt(m[3], 10) };
      }
    }
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
  }

  formatLongDate(value: string): string {
    return this.longDateFormatter.format(this.normalizeTimestamp(value));
  }

  formatWeekDate(value: string): string {
    return this.weekDateFormatter.format(this.normalizeTimestamp(value));
  }

  formatDailyDate(value: string): string {
    return this.dailyDateFormatter.format(this.normalizeTimestamp(value));
  }

  formatEventTime(value: string | null, referenceDate?: string | null): string {
    if (!value || typeof value !== 'string') {
      return '--:--';
    }

    // Accepts HH:MM, HH:MM:SS, and HH:MM:SS.xxxxxx (Java LocalTime microseconds).
    const timeMatch = value.match(/^(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/);
    if (timeMatch) {
      const [, hours, minutes, seconds] = timeMatch;

      // Use the log's actual date so DST rules (EDT vs EST) are applied correctly.
      let year = 1970, month = 0, day = 1;
      if (referenceDate) {
        const dateMatch = referenceDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (dateMatch) {
          year = parseInt(dateMatch[1], 10);
          month = parseInt(dateMatch[2], 10) - 1;
          day = parseInt(dateMatch[3], 10);
        }
      }

      // The backend stores as UTC — build in UTC and let formatter convert to America/New_York.
      const utcDate = new Date(Date.UTC(
        year, month, day,
        parseInt(hours, 10),
        parseInt(minutes, 10),
        seconds ? parseInt(seconds, 10) : 0
      ));

      return this.timeFormatter.format(utcDate);
    }

    const parsed = this.normalizeTimestamp(value);
    if (Number.isNaN(parsed.getTime())) {
      return '--:--';
    }
    return this.timeFormatter.format(parsed);
  }

  goBack(): void {
    this.location.back();
  }

  // --- Lógica para manejar el Modal de Corrección ---

  openCorrectionModal(daily: DailySummary, log: TimeLog | undefined): void {
    if (log) {
      // Si el log existe, abrimos el modal en modo EDICIÓN
      this.selectedLog.set(log);
      this.dateForNewLog.set(null);
    } else {
      // Si el log no existe, abrimos el modal en modo AÑADIR
      this.selectedLog.set(null);
      this.dateForNewLog.set(daily.date); // Pasamos la fecha del día
    }

    this.isModalOpen.set(true);
  }

  /** The first record of each day is always one its summary points to; the ones after it belong to the same day. */
  private splitDays(dailies: DailySummary[], logs: TimeLog[]): { daily: DailySummary; rows: ShiftRow[] }[] {
    const days = dailies.map(daily => ({ daily, rows: [] as ShiftRow[] }));
    const dayOfLog = new Map<number | null, (typeof days)[number]>();
    for (const day of days) {
      const { clockInLogId, startLunchLogId, endLunchLogId, clockOutLogId } = day.daily;
      [clockInLogId, startLunchLogId, endLunchLogId, clockOutLogId].forEach(id => id && dayOfLog.set(id, day));
    }

    const sorted = [...logs].sort((a, b) =>
      this.normalizeTimestamp(a.timestamp).getTime() - this.normalizeTimestamp(b.timestamp).getTime() || (a.id ?? 0) - (b.id ?? 0));
    let current = days[0];
    for (const log of sorted) {
      current = dayOfLog.get(log.id) ?? current;
      const column = COLUMN_ORDER.indexOf(log.eventType);
      const row = current?.rows.at(-1);
      // A record that does not come after the last one in the row starts a new row
      if (row && !COLUMN_ORDER.slice(column).some(type => row[type])) {
        row[log.eventType] = log;
      } else {
        current?.rows.push({ [log.eventType]: log });
      }
    }
    return days;
  }

  openAddModal(date: string): void {
    this.selectedLog.set(null);
    this.dateForNewLog.set(date);
    this.isModalOpen.set(true);
  }

  closeModal(): void {
    this.isModalOpen.set(false);
    this.selectedLog.set(null);
    this.dateForNewLog.set(null);
  }

  onSaveCorrection(): void {
    this.closeModal();
    // Recarga el reporte para ver los cambios
    if (this.userRole() === 'ROLE_ADMINISTRADOR') {
        const workerId = this.route.snapshot.params['workerId'];
        const { startDate, endDate } = this.route.snapshot.queryParams;
        this.loadAdminReport(workerId, startDate, endDate);
    } else {
        const { startDate, endDate } = this.route.snapshot.queryParams;
        this.loadWorkerReport(startDate, endDate);
    }
  }
}
