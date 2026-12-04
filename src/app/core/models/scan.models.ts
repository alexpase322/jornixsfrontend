import { TimeLog } from './timelog.models';

/** What the phone learns about a scan sign before anything is recorded. */
export interface ScanSign {
  workplaceName: string;
  companyName: string;
  signedIn: boolean;
  workerName: string | null;
  timeZone: string | null;
}

export type PunchAction = 'CLOCK_IN' | 'START_LUNCH' | 'END_LUNCH' | 'CLOCK_OUT' | 'LEAVE_FROM_LUNCH';

export type FixAction = 'FORGOT_CLOCK_IN' | 'LEAVE_FROM_LUNCH' | 'CHANGE_TO_LUNCH' | 'CHANGE_TO_CLOCK_OUT';

export interface ScanResult {
  status: 'RECORDED' | 'ALREADY_RECORDED' | 'CHOOSE';
  workerName: string;
  workplaceName: string;
  timeZone: string | null;
  timeLogId: number | null;
  eventType: TimeLog['eventType'] | null;
  // UTC without offset
  timestamp: string | null;
  // CHOOSE only, most likely first
  choices: PunchAction[];
  fixes: FixAction[];
  lunchMinutes: number | null;
  shiftMinutes: number | null;
  notice: string | null;
}

/** Where the phone is when it clocks in. */
export interface ScanPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export interface ScanLocation {
  timeLogId: number;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  denied?: boolean;
}
