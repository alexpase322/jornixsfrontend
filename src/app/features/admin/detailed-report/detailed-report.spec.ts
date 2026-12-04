import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DailySummary, DetailedPayrollReport } from '../../../core/models/admin.models';
import { TimeLog } from '../../../core/models/timelog.models';
import { DetailedReportComponent } from './detailed-report';

function log(id: number, eventType: TimeLog['eventType'], timestamp: string): TimeLog {
  return { id, eventType, timestamp, workWeekId: 1 };
}

/** As the API builds it: the first record of each type of the day. */
function day(date: string, logs: TimeLog[]): DailySummary {
  const first = (type: TimeLog['eventType']) => logs.find(item => item.eventType === type);
  return {
    date, workLocationName: 'Main office', totalHours: 4, dailyRate: 10, totalPay: 40,
    clockInTime: '', startLunchTime: '', endLunchTime: '', clockOutTime: '',
    clockInLogId: first('INGRESO')?.id ?? null, startLunchLogId: first('INICIO_ALMUERZO')?.id ?? null,
    endLunchLogId: first('FINAL_ALMUERZO')?.id ?? null, clockOutLogId: first('SALIDA')?.id ?? null,
    lunchMinutesTaken: 0, lunchMinutesDeducted: 0, lunchRuleApplied: false,
  };
}

describe('DetailedReportComponent', () => {
  let fixture: ComponentFixture<DetailedReportComponent>;
  let component: DetailedReportComponent;

  function show(days: { [date: string]: TimeLog[] }): void {
    TestBed.configureTestingModule({
      imports: [DetailedReportComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    fixture = TestBed.createComponent(DetailedReportComponent);
    component = fixture.componentInstance;
    component.report.set({
      workerId: 3, workerName: 'Ana', startDate: '2026-11-30', endDate: '2026-12-06',
      weeklySummaries: [{
        workWeek: { id: 1, startDate: '2026-11-30', endDate: '2026-12-06' },
        totalHours: 4, regularHours: 4, overtimeHours: 0, totalPay: 40, status: 'OPEN',
      }],
      dailySummariesByWeek: { 1: Object.entries(days).map(([date, logs]) => day(date, logs)) },
      // Not in order on purpose
      timeLogsByWeek: { 1: Object.values(days).flat().reverse() },
      grandTotalHours: 4, grandTotalRegularHours: 4, grandTotalOvertimeHours: 0, grandTotalPay: 40,
      adjustments: [], totalOtherEarnings: 0, totalDeductions: 0, netPay: 40,
    } as DetailedPayrollReport);
    fixture.detectChanges();
  }

  /** Ids of the records in each row, by column. */
  function ids(): (number | null)[][][] {
    return component.daysByWeek()['1'].map(({ rows }) => rows.map(row =>
      [row.INGRESO, row.INICIO_ALMUERZO, row.FINAL_ALMUERZO, row.SALIDA].map(item => item?.id ?? null)));
  }

  const twoShifts = [
    log(10, 'INGRESO', '2026-12-02T13:00:00'), log(11, 'SALIDA', '2026-12-02T17:00:00'),
    log(12, 'INGRESO', '2026-12-02T18:00:00'), log(13, 'SALIDA', '2026-12-02T18:00:01'),
  ];

  it('shows each shift of a day and edits its own clock-out', () => {
    show({ '2026-12-02': twoShifts });
    expect(ids()).toEqual([[[10, null, null, 11], [12, null, null, 13]]]);

    const rows: HTMLTableRowElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
    expect(rows.length).toBe(2);
    expect(rows[0].cells.length).toBe(10);
    expect(rows[0].cells[0].rowSpan).toBe(2);
    expect(rows[1].cells.length).toBe(5);
    const buttons = rows[1].querySelectorAll('button');
    buttons[buttons.length - 1].click();
    expect(component.selectedLog()).toEqual(twoShifts[3]);
  });

  it('shows a clock-out without a clock-in on a day that already has a shift', () => {
    show({ '2026-12-02': [...twoShifts.slice(0, 2), log(14, 'SALIDA', '2026-12-02T23:00:00')] });
    expect(ids()).toEqual([[[10, null, null, 11], [null, null, null, 14]]]);
  });

  it('keeps a normal day in one row, also after midnight UTC, and adds a missing record', () => {
    show({
      '2026-12-02': [
        log(1, 'INGRESO', '2026-12-02T22:00:00'), log(2, 'INICIO_ALMUERZO', '2026-12-03T01:00:00'),
        log(3, 'FINAL_ALMUERZO', '2026-12-03T01:30:00'), log(4, 'SALIDA', '2026-12-03T06:00:00'),
      ],
      '2026-12-03': [log(5, 'INGRESO', '2026-12-03T22:00:00')],
    });
    expect(ids()).toEqual([[[1, 2, 3, 4]], [[5, null, null, null]]]);

    const buttons = fixture.nativeElement.querySelectorAll('tbody tr')[1].querySelectorAll('button');
    buttons[buttons.length - 1].click();
    expect(component.selectedLog()).toBeNull();
    expect(component.dateForNewLog()).toBe('2026-12-03');
  });

  it('shows a second lunch and a repeated clock-in', () => {
    show({
      '2026-12-02': [
        log(1, 'INGRESO', '2026-12-02T13:00:00'), log(2, 'INGRESO', '2026-12-02T13:05:00'),
        log(3, 'INICIO_ALMUERZO', '2026-12-02T16:00:00'), log(4, 'FINAL_ALMUERZO', '2026-12-02T16:30:00'),
        log(5, 'INICIO_ALMUERZO', '2026-12-02T18:00:00'), log(6, 'SALIDA', '2026-12-02T19:00:00'),
      ],
    });
    expect(ids()).toEqual([[[1, null, null, null], [2, 3, 4, null], [null, 5, null, 6]]]);
  });
});
