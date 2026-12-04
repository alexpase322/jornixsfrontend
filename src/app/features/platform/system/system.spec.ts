import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { DataCheck, PlatformHealth, PlatformSessionRow } from '../../../core/models/platform.models';
import { NotificationService } from '../../../core/services/notification';
import { PlatformSession } from '../../../core/services/platform-session';
import { aHealth } from '../testing/fixtures';
import { TestPage } from '../testing/page';
import { DataChecksComponent } from './data-checks';
import { HealthComponent } from './health';
import { RecoverySectionComponent } from './recovery-section';
import { SessionsComponent } from './sessions';
import { PlatformSystemComponent } from './system';

describe('system', () => {
  let http: HttpTestingController;
  let page: TestPage;
  let notifications: jasmine.SpyObj<NotificationService>;

  beforeEach(() => {
    sessionStorage.clear();
    notifications = jasmine.createSpyObj('NotificationService', ['success', 'error', 'info']);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: NotificationService, useValue: notifications }]
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(PlatformSession).open({ token: 'opaque', email: 'owner@example.test', expiresAt: '2099-01-01T00:00:00' });
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  function create(component: Type<unknown>): void {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    page = new TestPage(fixture, http);
  }

  it('one part that fails does not stop the others', async () => {
    create(PlatformSystemComponent);
    page.answer('GET', 'health', aHealth());
    await page.refuse('GET', 'data-checks', 'Too slow.', 500);
    page.answer('GET', 'auth/sessions', []);
    page.answer('GET', 'auth/me', { email: 'owner@example.test', expiresAt: '2099-01-01T00:00:00', recoveryCodesLeft: 10 });
    expect(page.all('[role=alert]').map(alert => alert.textContent!.trim())).toEqual([jasmine.stringContaining('Too slow.')]);
    expect(page.text).toContain('Working');
    expect(page.text).toContain('10 codes left');
  });

  describe('health', () => {
    function open(health: Partial<PlatformHealth> = {}): void {
      create(HealthComponent);
      page.answer('GET', 'health', aHealth(health));
    }

    const badges = () => page.all('.ui-badge').map(badge => `${badge.textContent!.trim()}: ${badge.className.match(/ui-badge-(\w+)/)![1]}`);

    it('when everything works', () => {
      open({ lastPunchAt: new Date(Date.now() - 5 * 60_000).toISOString().slice(0, 19) });
      expect(badges()).toEqual(['Working: success', 'Working: success', 'Configured: success']);
      expect(page.text).toContain('Answered in 4 ms');
      expect(page.text).toContain('210 of 512 MB');
      expect(page.text).toContain('Last punch5 min ago');
      expect(page.text).toContain('Last Stripe eventNone');
    });

    it('when nothing does', () => {
      open({ database: { ok: false, ms: null }, stripe: { ok: false, error: 'Stripe does not accept our key.' }, mail: { configured: false } });
      expect(badges()).toEqual(['Not answering: danger', 'Not working: danger', 'Not configured: danger']);
      expect(page.text).toContain('Stripe does not accept our key.');
      expect(page.text).not.toContain('Answered in');
    });

    it('when the server does not answer', async () => {
      create(HealthComponent);
      page.call('GET', 'health').error(new ProgressEvent('error'));
      await page.settle();
      expect(page.root.querySelector('[role=alert]')!.textContent).toContain('The server did not answer.');
      page.click('Try again');
      page.answer('GET', 'health', aHealth());
      expect(page.root.querySelector('[role=alert]')).toBeNull();
    });

    it('sends a test e-mail, to who is signed in, after asking', () => {
      open();
      page.click('Send test e-mail');
      page.none('health/test-email');
      expect(page.dialog!.textContent).toContain('owner@example.test, and to nobody else');
      page.confirm.click();
      expect(page.answer('POST', 'health/test-email', null).request.body).toEqual({});
      expect(notifications.success).toHaveBeenCalledOnceWith('Test e-mail sent to owner@example.test');
      expect(page.dialog).toBeNull();
    });

    it('says why the e-mail was not sent', async () => {
      open();
      page.click('Send test e-mail');
      page.confirm.click();
      page.dialog!.querySelector('form')!.dispatchEvent(new Event('submit'));
      await page.refuse('POST', 'health/test-email', 'The mail server did not take it.', 502, 'MAIL_ERROR');
      expect(page.dialog!.querySelector('[role=alert]')!.textContent).toContain('The mail server did not take it.');
      expect(notifications.success).not.toHaveBeenCalled();
    });
  });

  describe('data checks', () => {
    function check(changes: Partial<DataCheck>): DataCheck {
      return { code: 'A', severity: 'warning', title: 'Something', explanation: 'What it means.', count: 0, rows: [], ...changes };
    }

    function open(checks: DataCheck[]): void {
      create(DataChecksComponent);
      page.answer('GET', 'data-checks', checks);
    }

    it('shows what was found first, the most serious first, with where', () => {
      open([
        check({ code: 'CLEAN', title: 'All good here' }),
        check({ code: 'WARN', title: 'A warning', count: 1, rows: [{ companyId: null, companyName: null, detail: 'in_1, 2 times' }] }),
        check({ code: 'BAD', title: 'A problem', severity: 'danger', count: 80, rows: [{ companyId: 7, companyName: 'Acme LLC', detail: '<i>Ana</i>' }] }),
      ]);
      expect(page.all('summary').map(summary => summary.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['80 foundA problem', '1 foundA warning']);
      expect(page.all('summary .ui-badge').map(badge => badge.className.match(/ui-badge-(\w+)/)![1])).toEqual(['danger', 'warning']);
      expect(page.all('details a').map(link => link.getAttribute('href'))).toEqual(['/platform/companies/7']);
      expect(page.text).toContain('The first 1 of 80.');
      expect(page.text).toContain('<i>Ana</i>');
      expect(page.root.querySelector('i')).toBeNull();
      expect(page.text).toContain('No company');
      expect(page.text).toContain('Nothing found in the others:All good here');
    });

    it('says that nothing was found', () => {
      open([check({})]);
      expect(page.text).toContain('Nothing was found.');
      expect(page.root.querySelector('details')).toBeNull();
    });

    it('checks again', async () => {
      open([check({})]);
      page.click('Check again');
      await page.refuse('GET', 'data-checks', 'Too slow.', 500);
      expect(page.root.querySelector('[role=alert]')!.textContent).toContain('Too slow.');
      page.click('Try again');
      page.answer('GET', 'data-checks', [check({})]);
      expect(page.root.querySelector('[role=alert]')).toBeNull();
    });
  });

  describe('my sessions', () => {
    const HERE: PlatformSessionRow = { id: 1, createdAt: '2026-12-03T10:00:00', lastUsedAt: '2026-12-03T12:00:00', ip: '10.0.0.1', userAgent: 'Chrome', current: true };
    const OTHER: PlatformSessionRow = { id: 2, createdAt: '2026-12-02T10:00:00', lastUsedAt: '2026-12-02T12:00:00', ip: null, userAgent: '<u>Unknown</u>', current: false };

    beforeEach(() => {
      create(SessionsComponent);
      page.answer('GET', 'auth/sessions', [HERE, OTHER]);
    });

    const items = () => page.all('li').map(item => item.textContent!.replace(/\s+/g, ' ').trim());

    it('tells which one is this', () => {
      expect(items()[0]).toContain('This session');
      expect(items()[1]).toContain('Unknown address');
      expect(items()[1]).toContain('<u>Unknown</u>');
      expect(page.root.querySelector('u')).toBeNull();
    });

    it('only the others can be closed here', () => {
      expect(page.all('li').map(item => item.querySelectorAll('button').length)).toEqual([0, 1]);
    });

    it('closes one after asking', () => {
      page.click('Close');
      page.none('auth/sessions/2');
      page.confirm.click();
      page.answer('DELETE', 'auth/sessions/2', null);
      expect(notifications.success).toHaveBeenCalledOnceWith('Session closed');
      expect(page.dialog).toBeNull();
      page.answer('GET', 'auth/sessions', [HERE]);
      expect(items().length).toBe(1);
      expect(sessionStorage.getItem('platform_token')).toBe('opaque');
    });

    it('says why it could not be closed', async () => {
      page.click('Close');
      page.confirm.click();
      await page.refuse('DELETE', 'auth/sessions/2', 'Try later.', 500);
      expect(page.dialog!.querySelector('[role=alert]')!.textContent).toContain('Try later.');
    });

    it('can try again', async () => {
      page.click('Refresh');
      await page.refuse('GET', 'auth/sessions', 'Try later.', 500);
      page.click('Try again');
      page.answer('GET', 'auth/sessions', []);
      expect(page.text).toContain('No open sessions.');
    });
  });

  describe('my recovery codes', () => {
    const CODES = ['ABCD-EFGH-IJKL-MNOP', 'QRST-UVWX-YZ23-4567'];

    function open(left: number): void {
      create(RecoverySectionComponent);
      page.answer('GET', 'auth/me', { email: 'owner@example.test', expiresAt: '2099-01-01T00:00:00', recoveryCodesLeft: left });
    }

    it('says how many are left, and when they are few', () => {
      open(10);
      expect(page.text).toContain('10 codes left');
      expect(page.text).not.toContain('Create new ones.');
    });

    it('asks for new ones when they are few', () => {
      open(1);
      expect(page.text).toContain('1 code left. Create new ones.');
    });

    it('creates new ones with a code of the authenticator app, and shows them until they are kept', () => {
      open(2);
      page.click('Create new codes');
      expect(page.confirm.disabled).toBeTrue();
      page.type('#recovery-code', ' 123456 ');
      page.confirm.click();
      expect(page.answer('POST', 'auth/recovery-codes', { recoveryCodes: CODES }).request.body).toEqual({ code: '123456' });
      expect(page.dialog).toBeNull();
      expect(page.all('li').map(item => item.textContent!.trim())).toEqual(CODES);
      expect(page.labels()).not.toContain('Create new codes');
      const done = page.all<HTMLButtonElement>('button').find(button => button.textContent!.trim() === 'Done')!;
      expect(done.disabled).toBeTrue();
      page.click('I saved these codes in a safe place.');
      page.click('Done');
      expect(page.text).not.toContain(CODES[0]);
      expect(page.text).toContain('2 codes left');
    });

    it('takes a recovery code too, whole', () => {
      open(2);
      page.click('Create new codes');
      const input = page.root.querySelector<HTMLInputElement>('#recovery-code')!;
      expect(input.maxLength).toBe(64);
      expect(input.inputMode).not.toBe('numeric');
      expect(page.root.querySelector('label[for=recovery-code]')!.textContent).toBe('Code of the authenticator app, or a recovery code');
      page.type('#recovery-code', CODES[0]);
      page.confirm.click();
      expect(page.answer('POST', 'auth/recovery-codes', { recoveryCodes: CODES }).request.body).toEqual({ code: CODES[0] });
    });

    it('does not create them with a wrong code, and keeps the session', async () => {
      open(5);
      page.click('Create new codes');
      page.type('#recovery-code', '000000');
      page.confirm.click();
      await page.refuse('POST', 'auth/recovery-codes', 'The code is not correct.', 401, 'BAD_CODE');
      expect(page.dialog!.querySelector('[role=alert]')!.textContent).toContain('The code is not correct.');
      expect(page.root.querySelector<HTMLInputElement>('#recovery-code')!.value).toBe('');
      expect(page.confirm.disabled).toBeTrue();
      expect(sessionStorage.getItem('platform_token')).toBe('opaque');
      page.click('Cancel');
      expect(page.text).toContain('5 codes left');
    });

    it('never keeps the codes in the browser', () => {
      open(2);
      page.click('Create new codes');
      page.type('#recovery-code', '123456');
      page.confirm.click();
      page.answer('POST', 'auth/recovery-codes', { recoveryCodes: CODES });
      expect(JSON.stringify({ ...sessionStorage, ...localStorage })).not.toContain('ABCD');
    });

    it('can try again', async () => {
      create(RecoverySectionComponent);
      await page.refuse('GET', 'auth/me', 'Try later.', 500);
      page.click('Try again');
      page.answer('GET', 'auth/me', { email: 'x', expiresAt: 'x', recoveryCodesLeft: 4 });
      expect(page.text).toContain('4 codes left');
    });
  });

  describe('a new authenticator', () => {
    const RECOVERY_CODE = 'ABCD-EFGH-IJKL-MNOP';
    let navigate: jasmine.Spy;

    function open(): void {
      create(PlatformSystemComponent);
      page.answer('GET', 'health', aHealth());
      page.answer('GET', 'data-checks', []);
      page.answer('GET', 'auth/sessions', []);
      page.answer('GET', 'auth/me', { email: 'owner@example.test', expiresAt: '2099-01-01T00:00:00', recoveryCodesLeft: 10 });
      navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      page.click('Set up a new authenticator');
    }

    it('says what happens, and asks for a code of the app or a recovery code', () => {
      open();
      const text = page.dialog!.textContent!;
      expect(text).toContain('every session of yours is closed');
      expect(text).toContain('sign in again');
      expect(text).toContain('scan a new QR code');
      const input = page.root.querySelector<HTMLInputElement>('#authenticator-code')!;
      expect(input.maxLength).toBe(64);
      expect(page.root.querySelector('label[for=authenticator-code]')!.textContent).toBe('Code of the authenticator app, or a recovery code');
      expect(page.confirm.disabled).toBeTrue();
      page.type('#authenticator-code', '   ');
      expect(page.confirm.disabled).toBeTrue();
      page.click('Cancel');
      expect(page.dialog).toBeNull();
      page.none('auth/totp/reset');
    });

    it('removes the one there is, forgets the session and the view, and goes to the sign-in', () => {
      open();
      sessionStorage.setItem('view_as_token', 'view');
      page.type('#authenticator-code', ` ${RECOVERY_CODE} `);
      page.confirm.click();
      page.confirm.click();
      expect(sessionStorage.getItem('platform_token')).toBe('opaque');
      expect(page.answer('POST', 'auth/totp/reset', null).request.body).toEqual({ code: RECOVERY_CODE });
      expect(sessionStorage.length).toBe(0);
      expect(navigate).toHaveBeenCalledOnceWith(['/platform/login']);
      expect(notifications.info).toHaveBeenCalledOnceWith(jasmine.stringContaining('Sign in'), jasmine.any(Number));
    });

    it('changes nothing with a wrong code', async () => {
      open();
      page.type('#authenticator-code', '000000');
      page.confirm.click();
      await page.refuse('POST', 'auth/totp/reset', 'The code is not correct.', 401, 'BAD_CODE');
      expect(page.dialog!.querySelector('[role=alert]')!.textContent).toContain('The code is not correct.');
      expect(page.root.querySelector<HTMLInputElement>('#authenticator-code')!.value).toBe('');
      expect(sessionStorage.getItem('platform_token')).toBe('opaque');
      expect(navigate).not.toHaveBeenCalled();
      expect(notifications.info).not.toHaveBeenCalled();
    });

    it('starts empty each time', async () => {
      open();
      page.type('#authenticator-code', '000000');
      page.confirm.click();
      await page.refuse('POST', 'auth/totp/reset', 'Wait 15 minutes.', 429, 'TOO_MANY_ATTEMPTS');
      page.click('Cancel');
      page.click('Set up a new authenticator');
      expect(page.dialog!.querySelector('[role=alert]')).toBeNull();
      expect(page.root.querySelector<HTMLInputElement>('#authenticator-code')!.value).toBe('');
    });
  });
});
