import { Component } from '@angular/core';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ViewAsGrant } from '../models/platform.models';
import { AuthService } from '../services/auth';
import { NotificationService } from '../services/notification';
import { PlatformSession } from '../services/platform-session';
import { authInterceptor } from './auth-interceptor';

const API = environment.apiUrl;
const READ_ONLY = 'You are viewing this company. Nothing can be changed or downloaded here.';
const SUSPENDED = 'This account is suspended. Please contact Jornixs support.';

@Component({ template: '' })
class Page {}

function jwt(role: string, seconds = 3600): string {
  const part = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${part({ alg: 'none' })}.${part({ authorities: [role], exp: Math.floor(Date.now() / 1000) + seconds })}.x`;
}

/** As the API writes it: UTC without offset. */
function inMinutes(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString().slice(0, 19);
}

function grant(minutes = 30): ViewAsGrant {
  return { token: 'view-token', expiresAt: inMinutes(minutes), companyId: 7, companyName: 'Acme', adminName: 'Ana Ruiz' };
}

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let auth: AuthService;
  let platform: PlatformSession;
  let notifications: NotificationService;
  let router: Router;
  let errors: HttpErrorResponse[];

  const OWN = jwt('ROLE_ADMINISTRADOR');

  function setup(): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([{ path: '**', component: Page }]),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    platform = TestBed.inject(PlatformSession);
    notifications = TestBed.inject(NotificationService);
    router = TestBed.inject(Router);
  }

  function openPlatform(token = 'opaque-token'): void {
    platform.open({ token, email: 'owner@example.test', expiresAt: inMinutes(480) });
  }

  async function view(minutes = 30): Promise<void> {
    auth.startViewAs(grant(minutes));
    await router.navigateByUrl('/admin/dashboard');
  }

  function send(method: string, url: string, options: object = {}): void {
    http.request(method, url, options).subscribe({ error: err => errors.push(err) });
  }

  function request(method: string, url: string, options: object = {}): TestRequest {
    send(method, url, options);
    return backend.expectOne(item => item.method === method && item.url === url);
  }

  function authorization(req: TestRequest): string | null {
    return req.request.headers.get('Authorization');
  }

  function bypass(req: TestRequest): string | null {
    return req.request.params.get('ngsw-bypass');
  }

  function messages(): string[] {
    return notifications.notifications().map(item => `${item.type}: ${item.message}`);
  }

  function nextTask(): Promise<unknown> {
    return new Promise(resolve => setTimeout(resolve));
  }

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    errors = [];
  });

  afterEach(() => {
    backend.verify();
    localStorage.clear();
    sessionStorage.clear();
  });

  describe('sessions of companies', () => {
    beforeEach(() => {
      localStorage.setItem('auth_token', OWN);
      setup();
    });

    it('sends the session of this browser to the API, as always', () => {
      const req = request('GET', `${API}/admin/workers`);
      expect(authorization(req)).toBe(`Bearer ${OWN}`);
      expect(bypass(req)).toBeNull();
      req.flush([]);
    });

    it('leaves everything outside the API untouched', () => {
      openPlatform();
      for (const url of ['/scan-api/abc', 'assets/i18n/en.json', 'https://other.test/api/platform/overview']) {
        const req = request('GET', url);
        expect(authorization(req)).toBeNull();
        expect(bypass(req)).toBeNull();
        req.flush({});
      }
    });

    it('does not log out because of an unexplained 403', () => {
      request('GET', `${API}/admin/workers`).flush(null, { status: 403, statusText: 'Forbidden' });
      expect(localStorage.getItem('auth_token')).toBe(OWN);
      expect(auth.isAuthenticated()).toBeTrue();
      expect(messages()).toEqual([]);
      expect(errors.length).toBe(1);
    });
  });

  describe('platform panel', () => {
    beforeEach(() => {
      localStorage.setItem('auth_token', OWN);
      setup();
    });

    it('sends only the platform token, never from the cache', () => {
      openPlatform();
      const req = request('GET', `${API}/platform/companies`);
      expect(authorization(req)).toBe('Bearer opaque-token');
      expect(bypass(req)).toBe('true');
      req.flush([]);
    });

    it('never sends the session of a company, nor the one being viewed', async () => {
      await view();
      for (const url of [`${API}/platform`, `${API}/platform/overview`, `${API}/platform?x=1`]) {
        const req = request('GET', url);
        expect(authorization(req)).withContext(url).toBeNull();
        req.flush({});
      }
    });

    it('removes an Authorization set by the caller', () => {
      openPlatform();
      const req = request('GET', `${API}/platform/overview`, { headers: { Authorization: `Bearer ${OWN}` } });
      expect(authorization(req)).toBe('Bearer opaque-token');
      req.flush({});
      platform.clear();
      const bare = request('GET', `${API}/platform/overview`, { headers: { Authorization: `Bearer ${OWN}` } });
      expect(authorization(bare)).toBeNull();
      bare.flush({});
    });

    it('never sends the platform token anywhere else, not even to names that start alike', () => {
      openPlatform();
      for (const url of [`${API}/platforms`, `${API}/platform-x/overview`, `${API}/admin/platform`, `${API}/auth/login`]) {
        const req = request('GET', url);
        expect(authorization(req)).withContext(url).toBe(`Bearer ${OWN}`);
        expect(bypass(req)).withContext(url).toBeNull();
        req.flush({});
      }
    });

    it('signs in without the session that may be open', () => {
      openPlatform();
      for (const path of ['login', 'totp/setup', 'totp/verify', 'password/request', 'password/reset']) {
        const req = request('POST', `${API}/platform/auth/${path}`);
        expect(authorization(req)).withContext(path).toBeNull();
        req.flush({});
      }
      const me = request('GET', `${API}/platform/auth/me`);
      expect(authorization(me)).toBe('Bearer opaque-token');
      me.flush({});
      // Needs the session, although it is below /totp
      const reset = request('POST', `${API}/platform/auth/totp/reset`);
      expect(authorization(reset)).toBe('Bearer opaque-token');
      reset.flush(null);
    });

    it('goes to the sign-in once when the session is over, and leaves the company session alone', async () => {
      openPlatform();
      await router.navigateByUrl('/platform/users?page=2');
      const navigate = spyOn(router, 'navigate').and.callThrough();
      send('GET', `${API}/platform/companies`);
      send('GET', `${API}/platform/overview`);
      for (const path of ['companies', 'overview']) {
        backend.expectOne(item => item.url === `${API}/platform/${path}`)
          .flush({ code: 'PLATFORM_SIGN_IN', message: 'Sign in.' }, { status: 401, statusText: 'Unauthorized' });
      }
      expect(platform.token()).toBeNull();
      expect(navigate).toHaveBeenCalledOnceWith(['/platform/login'], { queryParams: { next: '/platform/users?page=2' } });
      expect(localStorage.getItem('auth_token')).toBe(OWN);
      expect(auth.isAuthenticated()).toBeTrue();
      expect(errors.length).toBe(2);
    });

    it('drops the view of a company together with the platform session', async () => {
      openPlatform();
      await view();
      await router.navigateByUrl('/platform/companies/7');
      request('GET', `${API}/platform/companies`)
        .flush({ code: 'PLATFORM_SIGN_IN', message: 'Sign in.' }, { status: 401, statusText: 'Unauthorized' });
      expect(auth.viewAs()).toBeNull();
      expect(sessionStorage.getItem('view_as_token')).toBeNull();
      expect(localStorage.getItem('auth_token')).toBe(OWN);
    });

    it('keeps a newer session when an earlier one is refused late', () => {
      openPlatform('first');
      const late = request('GET', `${API}/platform/companies`);
      openPlatform('second');
      late.flush({ code: 'PLATFORM_SIGN_IN', message: 'Sign in.' }, { status: 401, statusText: 'Unauthorized' });
      expect(platform.token()).toBe('second');
    });

    it('keeps the session after any other refusal', () => {
      openPlatform();
      const navigate = spyOn(router, 'navigate');
      request('POST', `${API}/platform/auth/recovery-codes`).flush({ code: 'BAD_CODE', message: 'Wrong.' }, { status: 401, statusText: 'Unauthorized' });
      request('GET', `${API}/platform/overview`).flush(null, { status: 403, statusText: 'Forbidden' });
      request('GET', `${API}/platform/health`).flush('broken', { status: 500, statusText: 'Error' });
      expect(platform.token()).toBe('opaque-token');
      expect(navigate).not.toHaveBeenCalled();
      expect(errors.map(err => err.status)).toEqual([401, 403, 500]);
    });

    it('ignores that code when a company request answers it', () => {
      openPlatform();
      request('GET', `${API}/admin/workers`)
        .flush({ code: 'PLATFORM_SIGN_IN', message: 'x' }, { status: 401, statusText: 'Unauthorized' });
      expect(platform.token()).toBe('opaque-token');
    });
  });

  describe('viewing a company', () => {
    beforeEach(async () => {
      localStorage.setItem('auth_token', OWN);
      setup();
      openPlatform();
      await view();
    });

    it('reads with the token of the view, never from the cache', () => {
      for (const url of [`${API}/admin/dashboard-stats`, `${API}/timesheets`, `${API}/profile`]) {
        const req = request('GET', url, { params: { status: 'ALL' } });
        expect(authorization(req)).withContext(url).toBe('Bearer view-token');
        expect(bypass(req)).withContext(url).toBe('true');
        expect(req.request.params.get('status')).toBe('ALL');
        req.flush({});
      }
    });

    it('never sends it to /auth nor to the scan pages', () => {
      for (const path of ['login', 'register-company', 'complete-registration', 'forgot-password', 'reset-password']) {
        const req = request('POST', `${API}/auth/${path}`);
        expect(authorization(req)).withContext(path).toBe(`Bearer ${OWN}`);
        req.flush({});
      }
      const info = request('GET', `${API}/auth/registration-info`);
      expect(authorization(info)).toBe(`Bearer ${OWN}`);
      info.flush({});
      const scan = request('POST', '/scan-api/abc/scan');
      expect(authorization(scan)).toBeNull();
      scan.flush({});
    });

    it('changes nothing: no such request leaves the tab', () => {
      for (const [method, path] of [
        ['POST', 'admin/payroll/runs'], ['POST', 'admin/payroll/runs/preview'], ['PUT', 'admin/company'],
        ['DELETE', 'admin/workers/1'], ['POST', 'payments/create-portal-session'], ['HEAD', 'admin/company'],
      ]) {
        send(method, `${API}/${path}`);
        backend.expectNone(`${API}/${path}`);
      }
      expect(errors.length).toBe(6);
      expect(errors.every(err => err.status === 403 && err.error.code === 'READ_ONLY')).toBeTrue();
      expect(messages()).toEqual([`warning: ${READ_ONLY}`]);
      expect(auth.viewAs()).not.toBeNull();
    });

    it('does not invite into the company of the session of this browser', () => {
      send('POST', `${API}/auth/invite`, { responseType: 'text' });
      backend.expectNone(`${API}/auth/invite`);
      expect(errors[0].error.code).toBe('READ_ONLY');
    });

    it('shows one warning for a refusal of the server, and the page the same text', () => {
      const body = { code: 'READ_ONLY', message: 'Read only, says the server.' };
      request('GET', `${API}/admin/workers/1/w4`).flush(body, { status: 403, statusText: 'Forbidden' });
      expect(messages()).toEqual(['warning: Read only, says the server.']);
      notifications.error(errors[0].error.message);
      expect(messages()).toEqual(['warning: Read only, says the server.']);
      expect(auth.viewAs()).not.toBeNull();
      expect(localStorage.getItem('auth_token')).toBe(OWN);
    });

    it('understands a refusal that comes as text', () => {
      request('GET', `${API}/admin/a`, { responseType: 'text' })
        .flush(JSON.stringify({ code: 'READ_ONLY', message: READ_ONLY }), { status: 403, statusText: 'Forbidden' });
      expect(messages()).toEqual([`warning: ${READ_ONLY}`]);
      expect(errors[0].error).toEqual({ code: 'READ_ONLY', message: READ_ONLY });
    });

    it('understands a refusal that comes as a file', async () => {
      const answered = new Promise<HttpErrorResponse>(resolve =>
        http.get(`${API}/admin/payroll/forms/w2/pdf`, { responseType: 'blob' }).subscribe({ error: resolve }));
      backend.expectOne(item => item.url.endsWith('/w2/pdf'))
        .flush(new Blob([JSON.stringify({ code: 'READ_ONLY', message: READ_ONLY })]), { status: 403, statusText: 'Forbidden' });
      const err = await answered;
      expect(err.error.message).toBe(READ_ONLY);
      expect(messages()).toEqual([`warning: ${READ_ONLY}`]);
      expect(auth.viewAs()).not.toBeNull();
    });

    it('ends when its time is over, without going on with the session of this browser', async () => {
      await view(-1);
      // A page asks for several things at once
      send('GET', `${API}/admin/dashboard-stats`);
      send('GET', `${API}/admin/workers`);
      backend.expectNone(() => true);
      expect(errors.map(err => err.error.code)).toEqual(['VIEW_ENDED', 'VIEW_ENDED']);
      expect(messages().length).toBe(1);
      expect(messages()[0]).toContain('The view ended.');
      expect(sessionStorage.getItem('view_as_token')).toBeNull();

      await nextTask();
      expect(router.url).toBe('/platform/companies/7');
      expect(auth.viewAs()).toBeNull();
      expect(localStorage.getItem('auth_token')).toBe(OWN);

      const own = request('GET', `${API}/admin/workers`);
      expect(authorization(own)).toBe(`Bearer ${OWN}`);
      own.flush([]);
    });

    it('an expired view does not disturb pages outside the company', async () => {
      await view(-1);
      await router.navigateByUrl('/login');
      const req = request('POST', `${API}/payments/create-checkout-session`);
      expect(authorization(req)).toBe(`Bearer ${OWN}`);
      req.flush({});
      expect(auth.viewAs()).toBeNull();
      expect(messages()).toEqual([]);
      expect(router.url).toBe('/login');
    });

    for (const status of [401, 403]) {
      it(`ends when the server no longer knows it (${status}), and the own session survives`, async () => {
        send('GET', `${API}/admin/a`);
        send('GET', `${API}/admin/b`);
        for (const path of ['a', 'b']) {
          backend.expectOne(item => item.url === `${API}/admin/${path}`).flush(null, { status, statusText: 'No' });
        }
        expect(sessionStorage.getItem('view_as_token')).toBeNull();
        expect(messages().length).toBe(1);
        expect(errors.length).toBe(2);
        await nextTask();
        expect(auth.viewAs()).toBeNull();
        expect(localStorage.getItem('auth_token')).toBe(OWN);
        expect(router.url).toBe('/platform/companies/7');
      });
    }

    it('goes on after an explained 403 and after errors', () => {
      request('GET', `${API}/admin/a`).flush({ message: 'Not yours.' }, { status: 403, statusText: 'Forbidden' });
      request('GET', `${API}/admin/b`).flush({ message: 'Broken.' }, { status: 500, statusText: 'Error' });
      request('GET', `${API}/admin/c`).flush({ code: 'COMPANY_SUSPENDED', message: SUSPENDED }, { status: 403, statusText: 'Forbidden' });
      expect(auth.viewAs()).not.toBeNull();
      expect(localStorage.getItem('auth_token')).toBe(OWN);
    });

    it('a late refusal of an earlier view does not end the current one', () => {
      const late = request('GET', `${API}/admin/a`);
      auth.startViewAs({ ...grant(), token: 'second-view' });
      late.flush(null, { status: 403, statusText: 'Forbidden' });
      expect(auth.getToken()).toBe('second-view');
    });

    it('sends nothing with the own session while the view is being left', async () => {
      auth.exitViewAs();
      send('GET', `${API}/admin/workers`);
      backend.expectNone(() => true);
      expect(errors[0].error.code).toBe('VIEW_ENDED');
      await nextTask();
      expect(messages()).toEqual([]);
      expect(auth.viewAs()).toBeNull();
    });
  });

  describe('suspended company', () => {
    const body = { code: 'COMPANY_SUSPENDED', message: SUSPENDED };
    const refused = { status: 403, statusText: 'Forbidden' };

    beforeEach(() => {
      localStorage.setItem('auth_token', OWN);
      setup();
    });

    it('logs out once, with a message that stays', fakeAsync(() => {
      const logout = spyOn(auth, 'logout').and.callThrough();
      send('GET', `${API}/admin/a`);
      send('GET', `${API}/admin/b`);
      backend.expectOne(`${API}/admin/a`).flush(body, refused);
      backend.expectOne(`${API}/admin/b`).flush(body, refused);
      flushMicrotasks();
      tick(60_000);
      expect(logout).toHaveBeenCalledTimes(1);
      expect(localStorage.getItem('auth_token')).toBeNull();
      expect(auth.isAuthenticated()).toBeFalse();
      expect(router.url).toBe('/login');
      expect(messages()).toEqual([`error: ${SUSPENDED}`]);
      expect(errors.length).toBe(2);
    }));

    it('also when the body comes as text', fakeAsync(() => {
      request('PUT', `${API}/admin/a`, { responseType: 'text' }).flush(JSON.stringify(body), refused);
      flushMicrotasks();
      expect(localStorage.getItem('auth_token')).toBeNull();
      expect(messages()).toEqual([`error: ${SUSPENDED}`]);
    }));

    it('also when inviting a worker, the only call below /auth that needs the session', fakeAsync(() => {
      request('POST', `${API}/auth/invite`, { responseType: 'text' }).flush(JSON.stringify(body), refused);
      flushMicrotasks();
      expect(localStorage.getItem('auth_token')).toBeNull();
    }));

    it('a late refusal does not close a session opened since', () => {
      const late = request('GET', `${API}/admin/a`);
      const newer = jwt('ROLE_TRABAJADOR', 7200);
      localStorage.setItem('auth_token', newer);
      late.flush(body, refused);
      expect(localStorage.getItem('auth_token')).toBe(newer);
      expect(messages()).toEqual([]);
    });

    it('leaves the message to the form on log in and registration', () => {
      localStorage.removeItem('auth_token');
      for (const path of ['login', 'complete-registration']) {
        request('POST', `${API}/auth/${path}`).flush(body, refused);
      }
      expect(messages()).toEqual([]);
      expect(errors[0].error).toEqual(body);
    });

    it('does nothing without that code and status', () => {
      request('GET', `${API}/admin/a`).flush({ code: 'OTHER', message: SUSPENDED }, refused);
      request('GET', `${API}/admin/b`).flush(body, { status: 400, statusText: 'Bad' });
      expect(localStorage.getItem('auth_token')).toBe(OWN);
    });
  });
});
