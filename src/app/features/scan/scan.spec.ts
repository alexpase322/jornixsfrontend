import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { authInterceptor } from '../../core/interceptors/auth-interceptor';
import { ScanResult, ScanSign } from '../../core/models/scan.models';
import { ScanComponent } from './scan';

const TOKEN = 'Abc_123';
const BASE = `/scan-api/${TOKEN}`;

function sign(signedIn: boolean): ScanSign {
  return { workplaceName: 'Main office', companyName: 'Acme', signedIn, workerName: signedIn ? 'Ana' : null, timeZone: 'America/New_York' };
}

function result(changes: Partial<ScanResult> = {}): ScanResult {
  return {
    status: 'RECORDED', workerName: 'Ana', workplaceName: 'Main office', timeZone: 'America/New_York', timeLogId: 7,
    eventType: 'INGRESO', timestamp: '2026-12-03T13:02:11.123456', choices: [], fixes: [], lunchMinutes: null,
    shiftMinutes: null, notice: null, ...changes,
  };
}

function jwt(role: string, exp: number): string {
  const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${part({ alg: 'none' })}.${part({ authorities: [role], exp })}.x`;
}

const LATER = Math.floor(Date.now() / 1000) + 3600;

@Component({ template: '' })
class OtherPage {}

describe('ScanComponent', () => {
  let fixture: ComponentFixture<ScanComponent>;
  let component: ScanComponent;
  let http: HttpTestingController;
  let replaceState: jasmine.Spy;
  let getPosition: jasmine.Spy;

  function open(token = TOKEN, navigationType = 'navigate'): void {
    spyOn(performance, 'getEntriesByType').and.returnValue([{ type: navigationType } as any]);
    TestBed.configureTestingModule({
      imports: [ScanComponent],
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ token }) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    replaceState = spyOn(TestBed.inject(Location), 'replaceState');
    fixture = TestBed.createComponent(ScanComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  function text(): string {
    fixture.detectChanges();
    return fixture.nativeElement.textContent;
  }

  function button(label: string): HTMLButtonElement {
    fixture.detectChanges();
    const all: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button'));
    const found = all.find(item => item.textContent!.includes(label));
    if (!found) {
      throw new Error(`No button "${label}"`);
    }
    return found;
  }

  beforeEach(() => {
    localStorage.clear();
    getPosition = spyOn(navigator.geolocation, 'getCurrentPosition');
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('records once, shows the time of the sign, and replaces the address', () => {
    open();
    const get = http.expectOne(BASE);
    expect(get.request.method).toBe('GET');
    get.flush(sign(true));

    const scan = http.expectOne(`${BASE}/scan`);
    expect(scan.request.headers.get('X-Jornixs-Scan')).toBe('1');
    expect(scan.request.headers.has('Authorization')).toBeFalse();
    expect(scan.request.body.scanId).toMatch(/^[0-9a-f-]{36}$/);
    expect(replaceState).not.toHaveBeenCalled();
    scan.flush(result());

    expect(replaceState).toHaveBeenCalledOnceWith('/s/done');
    expect(text()).toContain('Clocked in');
    expect(text()).toMatch(/8:02.AM/);
    expect(text()).toContain('Main office');

    document.dispatchEvent(new Event('visibilitychange'));
    http.expectNone(BASE);
  });

  // --- Location to clock in ---

  const HERE = { latitude: 1, longitude: 2, accuracy: 3 };
  const CONFLICT = { status: 409, statusText: 'Conflict' };

  function refuse(path: string, code: string, message = 'x') {
    const request = http.expectOne(`${BASE}/${path}`);
    request.flush({ code, message }, CONFLICT);
    return request.request.body;
  }

  it('finds the phone when the step is a clock-in and repeats the same step with the position', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    const first = http.expectOne(`${BASE}/scan`);
    expect(first.request.body.position).toBeUndefined();
    expect(getPosition).not.toHaveBeenCalled();
    first.flush({ code: 'LOCATION_REQUIRED', message: 'x' }, CONFLICT);

    expect(text()).toContain('Checking your location');
    expect(getPosition).toHaveBeenCalledTimes(1);
    expect(getPosition.calls.mostRecent().args[2].enableHighAccuracy).toBeTrue();
    component.scan(); // still busy
    getPosition.calls.mostRecent().args[0]({ coords: HERE });
    const second = http.expectOne(`${BASE}/scan`);
    expect(second.request.body).toEqual({ scanId: first.request.body.scanId, position: HERE });
    second.flush(result());

    expect(text()).toContain('Clocked in');
    expect(getPosition).toHaveBeenCalledTimes(1);
    http.expectNone(`${BASE}/location`);
  });

  it('explains a blocked location and tries again', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    const { scanId } = refuse('scan', 'LOCATION_REQUIRED');
    getPosition.calls.mostRecent().args[1]({ code: 1 });
    expect(text()).toContain('Allow your location to clock in');
    expect(text()).toContain('Nothing was recorded');
    expect(replaceState).not.toHaveBeenCalled();

    button('Try again').click();
    expect(getPosition).toHaveBeenCalledTimes(2);
    getPosition.calls.mostRecent().args[0]({ coords: HERE });
    const again = http.expectOne(`${BASE}/scan`);
    expect(again.request.body.scanId).toBe(scanId);
    again.flush(result());
    expect(component.phase()).toBe('result');
  });

  it('accepts a rough position when the precise one takes too long', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    refuse('scan', 'LOCATION_REQUIRED');
    getPosition.calls.mostRecent().args[1]({ code: 3 });
    expect(component.phase()).toBe('locating');
    expect(getPosition.calls.mostRecent().args[2].enableHighAccuracy).toBeFalse();
    getPosition.calls.mostRecent().args[1]({ code: 3 });
    expect(text()).toContain('We could not find your location');
  });

  it('does not wait forever for the permission, and ignores a late answer', () => {
    jasmine.clock().install();
    try {
      open();
      http.expectOne(BASE).flush(sign(true));
      refuse('scan', 'LOCATION_REQUIRED');
      const [late] = getPosition.calls.mostRecent().args;
      jasmine.clock().tick(75000);
      expect(component.phase()).toBe('location');
      late({ coords: HERE });
      http.expectNone(`${BASE}/scan`);
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('says how far the workplace is, and lets the worker try again on arrival', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    refuse('scan', 'LOCATION_REQUIRED');
    getPosition.calls.mostRecent().args[0]({ coords: HERE });
    refuse('scan', 'OUTSIDE_AREA', 'You are about 1.1 km from Main office.');
    expect(text()).toContain('You are not at the workplace');
    expect(text()).toContain('You are about 1.1 km from Main office.');

    button('Try again').click();
    getPosition.calls.mostRecent().args[0]({ coords: HERE });
    refuse('scan', 'LOCATION_NOT_PRECISE');
    expect(text()).toContain('not precise enough');

    button('Try again').click();
    getPosition.calls.mostRecent().args[0]({ coords: HERE });
    http.expectOne(`${BASE}/scan`).error(new ProgressEvent('error'));
    expect(text()).toContain('No connection');
    button('Retry').click();
    getPosition.calls.mostRecent().args[0]({ coords: HERE });
    http.expectOne(`${BASE}/scan`).flush(result());
    expect(text()).toContain('Clocked in');
    expect(text()).not.toContain('could not reach');
  });

  it('checks the place of a clock-in that was chosen', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result({ status: 'CHOOSE', timeLogId: null, eventType: null, timestamp: null, choices: ['CLOCK_IN'] }));
    button('Clock in').click();
    const { scanId } = refuse('punch', 'LOCATION_REQUIRED');
    getPosition.calls.mostRecent().args[0]({ coords: HERE });
    const punch = http.expectOne(`${BASE}/punch`);
    expect(punch.request.body).toEqual({ scanId, action: 'CLOCK_IN', position: HERE });
    punch.flush(result());
    expect(component.phase()).toBe('result');
  });

  it('does not ask for the location again when a clock-in is corrected', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result({ fixes: ['FORGOT_CLOCK_IN'] }));
    button('forgot to clock in').click();
    http.expectOne(`${BASE}/fix`).flush(result({ eventType: 'SALIDA' }));
    expect(getPosition).not.toHaveBeenCalled();
  });

  // --- Location of the other records ---

  it('asks for the location of a clock-out after recording and never waits for it', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    expect(getPosition).not.toHaveBeenCalled();
    http.expectOne(`${BASE}/scan`).flush(result({ eventType: 'SALIDA' }));
    expect(component.phase()).toBe('result');

    const [ok, , options] = getPosition.calls.mostRecent().args;
    expect(options).toEqual({ enableHighAccuracy: true, timeout: 6000 });
    ok({ coords: { latitude: 1, longitude: 2, accuracy: 3 } });
    const request = http.expectOne(`${BASE}/location`);
    expect(request.request.body).toEqual({ timeLogId: 7, latitude: 1, longitude: 2, accuracy: 3 });
    request.flush({}, { status: 500, statusText: 'error' });
    expect(component.phase()).toBe('result');
    expect(component.errorMessage()).toBeNull();
  });

  it('reports a denied location', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result({ eventType: 'SALIDA' }));
    getPosition.calls.mostRecent().args[1]({ code: 1 });
    expect(http.expectOne(`${BASE}/location`).request.body).toEqual({ timeLogId: 7, denied: true });
  });

  it('asks for the location on a repeated scan, in case the first page was closed too early', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result({ status: 'ALREADY_RECORDED', eventType: 'SALIDA' }));
    expect(getPosition).toHaveBeenCalledTimes(1);
    expect(text()).toContain('Already recorded');
  });

  it('retries a failed scan with the same scan id', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    const first = http.expectOne(`${BASE}/scan`);
    first.error(new ProgressEvent('error'));
    expect(replaceState).not.toHaveBeenCalled();

    button('Retry').click();
    const second = http.expectOne(`${BASE}/scan`);
    expect(second.request.body.scanId).toBe(first.request.body.scanId);
    second.flush(result());
    expect(component.phase()).toBe('result');
  });

  it('signs in and then scans', () => {
    open();
    http.expectOne(BASE).flush(sign(false));
    expect(text()).toContain('Sign in to record your time');
    component.signInForm.setValue({ email: 'ana@acme.com', password: 'secret' });
    component.signIn();
    component.signIn();
    const request = http.expectOne(`${BASE}/sign-in`);
    expect(request.request.body).toEqual({ email: 'ana@acme.com', password: 'secret' });
    request.flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result());
    expect(component.phase()).toBe('result');
    expect(component.signInForm.value.password).toBe('');
  });

  it('shows why the sign-in failed', () => {
    open();
    http.expectOne(BASE).flush(sign(false));
    component.signInForm.setValue({ email: 'ana@acme.com', password: 'bad' });
    component.signIn();
    http.expectOne(`${BASE}/sign-in`).flush({ code: 'BAD_LOGIN', message: 'Wrong e-mail or password.' }, { status: 401, statusText: 'Unauthorized' });
    expect(text()).toContain('Wrong e-mail or password.');
  });

  it('links the phone with a worker session', () => {
    const token = jwt('ROLE_TRABAJADOR', LATER);
    localStorage.setItem('auth_token', token);
    open();
    const get = http.expectOne(BASE);
    expect(get.request.headers.has('Authorization')).toBeFalse();
    get.flush(sign(false));
    const link = http.expectOne(`${BASE}/link`);
    expect(link.request.headers.get('Authorization')).toBe(`Bearer ${token}`);
    expect(link.request.headers.get('X-Jornixs-Scan')).toBe('1');
    link.flush(sign(true));
    expect(http.expectOne(`${BASE}/scan`).request.headers.has('Authorization')).toBeFalse();
  });

  it('never uses an administrator session or an expired one', () => {
    localStorage.setItem('auth_token', jwt('ROLE_ADMINISTRADOR', LATER));
    open();
    http.expectOne(BASE).flush(sign(false));
    http.expectNone(`${BASE}/link`);
    expect(component.phase()).toBe('signIn');

    localStorage.setItem('auth_token', jwt('ROLE_TRABAJADOR', 1));
    expect((component as any).authService.workerToken()).toBeNull();
  });

  it('asks before recording when the tab was reloaded or restored', () => {
    open(TOKEN, 'reload');
    http.expectOne(BASE).flush(sign(true));
    http.expectNone(`${BASE}/scan`);
    expect(component.phase()).toBe('confirm');
    button('Record my time').click();
    http.expectOne(`${BASE}/scan`).flush(result());
  });

  async function openRoutes(): Promise<RouterTestingHarness> {
    spyOn(performance, 'getEntriesByType').and.returnValue([{ type: 'navigate' } as any]);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: 's/:token', component: ScanComponent }, { path: 'login', component: OtherPage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Router).setUpLocationChangeListener();
    return RouterTestingHarness.create();
  }

  it('asks before recording when it is reached from inside the app with the Back button', async () => {
    const harness = await openRoutes();
    await harness.navigateByUrl(`/s/${TOKEN}`, ScanComponent);
    http.expectOne(BASE).flush(sign(false));

    await harness.navigateByUrl('/login');
    localStorage.setItem('auth_token', jwt('ROLE_TRABAJADOR', LATER));
    TestBed.inject(Location).back();
    await new Promise(resolve => setTimeout(resolve));
    await harness.fixture.whenStable();
    harness.detectChanges();

    http.expectOne(BASE).flush(sign(false));
    http.expectOne(`${BASE}/link`).flush(sign(true));
    http.expectNone(`${BASE}/scan`);
    harness.detectChanges();
    expect(harness.routeNativeElement!.textContent).toContain('Nothing has been recorded yet');
  });

  it('records when the scan is the first page of the document', async () => {
    const harness = await openRoutes();
    const page = await harness.navigateByUrl(`/s/${TOKEN}`, ScanComponent);
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result());
    expect(page.phase()).toBe('result');
  });

  it('sends nothing when /s/done is opened directly', () => {
    open('done');
    expect(text()).toContain('Scan the sign to record your time');
  });

  it('offers the choices and records the one tapped, only once', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    const scan = http.expectOne(`${BASE}/scan`);
    scan.flush(result({ status: 'CHOOSE', timeLogId: null, eventType: null, timestamp: null, choices: ['START_LUNCH', 'CLOCK_OUT'] }));
    button('Clock out').click();
    component.choose('START_LUNCH');
    const punch = http.expectOne(`${BASE}/punch`);
    expect(punch.request.body.action).toBe('CLOCK_OUT');
    expect(punch.request.body.scanId).not.toBe(scan.request.body.scanId);
    punch.flush(result({ eventType: 'SALIDA', shiftMinutes: 485 }));
    expect(text()).toContain('Worked this shift: 8 h 5 min');
  });

  it('explains a state that changed', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result({ status: 'CHOOSE', choices: ['CLOCK_OUT'] }));
    button('Clock out').click();
    http.expectOne(`${BASE}/punch`).flush({ code: 'STATE_CHANGED', message: 'x' }, { status: 409, statusText: 'Conflict' });
    expect(text()).toContain('Scan again');
  });

  it('applies a fix to the event just recorded', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result({ fixes: ['FORGOT_CLOCK_IN'] }));
    button("I'm leaving, I forgot to clock in").click();
    const fix = http.expectOne(`${BASE}/fix`);
    expect(fix.request.body).toEqual({ scanId: jasmine.any(String), timeLogId: 7, action: 'FORGOT_CLOCK_IN' });
    fix.flush(result({ eventType: 'SALIDA' }));
    expect(text()).toContain('Clocked out');
  });

  it('keeps the answer on screen when a fix fails', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result({ fixes: ['FORGOT_CLOCK_IN'] }));
    button('forgot to clock in').click();
    http.expectOne(`${BASE}/fix`).flush({ message: 'Too late to change it.' }, { status: 400, statusText: 'Bad' });
    expect(text()).toContain('Clocked in');
    expect(text()).toContain('Too late to change it.');
  });

  it('shows a friendly page for an unknown sign', () => {
    open();
    http.expectOne(BASE).flush({ code: 'SIGN_NOT_FOUND', message: 'x' }, { status: 404, statusText: 'Not found' });
    expect(text()).toContain('This sign is no longer valid');
  });

  it('asks to sign in again when the phone is no longer linked', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush({ code: 'NOT_LINKED', message: 'x' }, { status: 401, statusText: 'Unauthorized' });
    expect(component.phase()).toBe('signIn');
  });

  it('switches user without losing the answer when cancelled', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result());
    button('Not Ana? Switch user').click();
    expect(component.phase()).toBe('signIn');
    button('Cancel').click();
    expect(component.phase()).toBe('result');
  });

  it('does not show an old answer when the page comes back from memory', () => {
    open();
    http.expectOne(BASE).flush(sign(true));
    http.expectOne(`${BASE}/scan`).flush(result());
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    expect(text()).toContain('Scan the sign to record your time');
  });

  it('is hidden from search engines only while it is open', () => {
    open('done');
    const robots = () => document.querySelector('meta[name="robots"]')?.getAttribute('content');
    expect(robots()).toContain('noindex');
    fixture.destroy();
    expect(robots() ?? '').not.toContain('noindex');
  });
});
