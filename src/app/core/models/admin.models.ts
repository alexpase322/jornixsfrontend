export interface DashboardStats {
  totalWorkers: number;
  activeWorkersToday: number;
  totalHoursThisWeek: number;
  estimatedWeeklyPayroll: number;
}

import { WorkerType } from './payroll.models';

export interface Worker {
  id: number;
  fullName: string;
  email: string;
  hourlyRate: number;
  active: boolean;
  workLocationId: number | null;
  workLocationName: string;
  workerType: WorkerType;
  // W-2 employees only: whether a Form W-4 is on file
  hasW4: boolean;
}

// Interfaz para la petición de actualización
export interface UpdateWorkerRequest {
  fullName: string;
  hourlyRate: number;
  active: boolean;
  workLocationId?: number | null;
  workerType?: WorkerType;
}

export interface InviteRequest {
  email: string;
  hourlyRate: number;
  workLocationId?: number | null;
  workerType?: WorkerType;
}

export interface ConsolidatedPayrollEntry {
  workerId: number;
  workerName: string;
  workerType: WorkerType;
  totalRegularHours: number;
  totalOvertimeHours: number;
  totalHours: number;
  totalPay: number;
  // Other income (tips, bonus) and deductions dated inside the period; netPay = totalPay + otherEarnings - deductions
  otherEarnings: number;
  deductions: number;
  netPay: number;
  // Workplaces the counted work weeks belong to
  workLocationName: string;
}

/** Hours and pay of one workplace over the report period. */
export interface LocationTotal {
  workLocationId: number | null;
  workLocationName: string;
  workers: number;
  totalHours: number;
  totalPay: number;
}

export interface ConsolidatedPayrollReport {
  startDate: string;
  endDate: string;
  entries: ConsolidatedPayrollEntry[];
  grandTotalPay: number;
  // Set when the report was asked for one workplace only
  workLocationId: number | null;
  workLocationName: string | null;
  locationTotals: LocationTotal[];
  totalOtherEarnings: number;
  totalDeductions: number;
  grandNetPay: number;
}

export interface DailySummary {
  date: string;
  workLocationName: string;
  clockInTime: string;
  startLunchTime: string;
  endLunchTime: string;
  clockOutTime: string;
  totalHours: number;
  dailyRate: number;
  totalPay: number;
  clockInLogId: number | null;
  startLunchLogId: number | null;
  endLunchLogId: number | null;
  clockOutLogId: number | null;
  // Lunch punched and lunch taken off the day; the second is larger when the company rule applied
  lunchMinutesTaken: number;
  lunchMinutesDeducted: number;
  lunchRuleApplied: boolean;
}
export interface WeeklySummary {
  workWeek: { id: number; startDate: string; endDate: string; };
  totalHours: number;
  regularHours: number;
  overtimeHours: number;
  totalPay: number;
  status: 'OPEN' | 'SUBMITTED' | 'APPROVED' | 'REJECTED'; 
}

import { TimeLog } from './timelog.models';
import { PayAdjustment } from './payroll.models';
export interface DetailedPayrollReport {
  workerId: number;
  workerName: string;
  startDate: string;
  endDate: string;
  weeklySummaries: WeeklySummary[];
  dailySummariesByWeek: { [weekId: string]: DailySummary[] }; // <-- Propiedad que faltaba
  timeLogsByWeek: { [weekId: string]: TimeLog[] };           // <-- Propiedad para la edición
  grandTotalHours: number;
  grandTotalRegularHours: number;
  grandTotalOvertimeHours: number;
  grandTotalPay: number;
  // Other income and deductions dated inside the period, and what is left to pay
  adjustments: PayAdjustment[];
  totalOtherEarnings: number;
  totalDeductions: number;
  netPay: number;
}

/** Something about a worker's time that an administrator should look at. */
export interface TimeAlert {
  // Null for a shift that is still open: it leaves the list when it is corrected
  id: number | null;
  type: string;
  workerId: number;
  workerName: string;
  workplaceName: string | null;
  date: string | null;
  createdAt: string | null;
  detail: string | null;
  resolvable: boolean;
}

/** A phone that records time without asking for the password. */
export interface LinkedPhone {
  id: number;
  label: string | null;
  createdAt: string;
  lastUsedAt: string | null;
}
