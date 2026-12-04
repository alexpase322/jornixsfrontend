import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '../../core/services/auth';
import { TimeLog } from '../../core/models/timelog.models';
import { TimeCorrectionModalComponent } from './time-correction-modal';
import { localInputToUtc, utcToLocalInput } from '../utils/utc-time';

describe('TimeCorrectionModalComponent', () => {
  let http: HttpTestingController;

  function open(role: string, log: TimeLog | null, dateForNewLog: string | null = null) {
    TestBed.configureTestingModule({
      imports: [TimeCorrectionModalComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: { userRole: signal(role) } }],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(TimeCorrectionModalComponent);
    fixture.componentRef.setInput('logToEdit', log);
    fixture.componentRef.setInput('dateForNewLog', dateForNewLog);
    fixture.componentRef.setInput('workerId', 5);
    fixture.detectChanges();
    return fixture;
  }

  const log: TimeLog = { id: 9, eventType: 'INGRESO', timestamp: '2026-12-03T13:02:11.5', workWeekId: 1 };

  it('shows local time and sends UTC without offset', () => {
    const fixture = open('ROLE_ADMINISTRADOR', log);
    const form = fixture.componentInstance.correctionForm;
    const local = new Date('2026-12-03T13:02:11Z');
    expect(form.value.timestamp).toBe(
      `${local.getFullYear()}-12-${String(local.getDate()).padStart(2, '0')}T${String(local.getHours()).padStart(2, '0')}:02`);

    form.patchValue({ timestamp: utcToLocalInput('2026-12-03T14:30:00') });
    fixture.componentInstance.onSave();
    fixture.componentInstance.onSave();
    const request = http.expectOne(r => r.url.endsWith('/admin/timelogs/correction'));
    expect(request.request.body).toEqual({ workerId: 5, eventType: 'INGRESO', timestamp: '2026-12-03T14:30:00', timeLogIdToEdit: 9 });
  });

  it('keeps the seconds of a time that was not changed', () => {
    const fixture = open('ROLE_TRABAJADOR', log);
    fixture.componentInstance.correctionForm.patchValue({ eventType: 'SALIDA' });
    fixture.componentInstance.onSave();
    const request = http.expectOne(r => r.url.endsWith('/worker/timelogs/correction'));
    expect(request.request.body).toEqual({ eventType: 'SALIDA', timestamp: '2026-12-03T13:02:11', timeLogIdToEdit: 9 });
  });

  it('treats the date of a new record as local', () => {
    const fixture = open('ROLE_TRABAJADOR', null, '2026-12-03');
    expect(fixture.componentInstance.correctionForm.value.timestamp).toBe('2026-12-03T12:00');
    fixture.componentInstance.correctionForm.patchValue({ eventType: 'INGRESO' });
    fixture.componentInstance.onSave();
    const request = http.expectOne(r => r.url.endsWith('/worker/timelogs/correction'));
    expect(request.request.body.timestamp).toBe(localInputToUtc('2026-12-03T12:00'));
    expect(new Date(`${request.request.body.timestamp}Z`).getHours()).toBe(12);
  });

  it('shows the error of the API in the modal', async () => {
    const fixture = open('ROLE_TRABAJADOR', log);
    let saved = false;
    fixture.componentInstance.save.subscribe(() => saved = true);
    fixture.componentInstance.onSave();
    http.expectOne(() => true).flush({ message: 'The time cannot be in the future.' }, { status: 400, statusText: 'Bad' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('The time cannot be in the future.');
    expect(saved).toBeFalse();
  });
});
