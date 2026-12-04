import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, ParamMap, Router, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { authInterceptor } from '../../../core/interceptors/auth-interceptor';
import { PlatformCompanyDetail } from '../../../core/models/platform.models';
import { AuthService } from '../../../core/services/auth';
import { NotificationService } from '../../../core/services/notification';
import { PlatformSession } from '../../../core/services/platform-session';
import { addDays, companyToday } from '../shared/format';
import { aDetail } from '../testing/fixtures';
import { PlatformCompanyComponent } from './company';

const TODAY = companyToday('America/New_York');

function inMinutes(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000).toISOString().slice(0, 19);
}

describe('PlatformCompanyComponent', () => {
  let fixture: ComponentFixture<PlatformCompanyComponent>;
  let http: HttpTestingController;
  let notifications: jasmine.SpyObj<NotificationService>;
  let query: BehaviorSubject<ParamMap>;
  let params: BehaviorSubject<ParamMap>;

  const root = (): HTMLElement => fixture.nativeElement;
  const text = () => root().textContent!;
  const button = (label: string) => Array.from(root().querySelectorAll('button')).find(found => found.textContent!.trim() === label);
  const confirm = () => root().querySelector<HTMLButtonElement>('app-confirm-dialog button[type=submit]')!;

  function call(method: string, path: string): TestRequest {
    return http.expectOne(req => req.method === method && req.url === `${environment.apiUrl}/platform/${path}`);
  }

  async function settle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  function create(id = '7', tab?: string): void {
    params = new BehaviorSubject(convertToParamMap({ id }));
    query = new BehaviorSubject(convertToParamMap(tab ? { tab } : {}));
    notifications = jasmine.createSpyObj('NotificationService', ['success', 'error']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params, queryParamMap: query } },
        { provide: NotificationService, useValue: notifications },
      ]
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(PlatformSession).open({ token: 'opaque', email: 'owner@example.test', expiresAt: inMinutes(60) });
    fixture = TestBed.createComponent(PlatformCompanyComponent);
    fixture.detectChanges();
  }

  function answer(detail: PlatformCompanyDetail): void {
    call('GET', 'companies/7').flush(detail);
    fixture.detectChanges();
  }

  function open(detail: PlatformCompanyDetail = aDetail(), tab?: string): void {
    create('7', tab);
    answer(detail);
  }

  function click(label: string): void {
    const found = button(label);
    if (!found) {
      throw new Error(`No button "${label}"`);
    }
    found.click();
    fixture.detectChanges();
  }

  function type(selector: string, value: string): void {
    const input = root().querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function pickDate(selector: string, value: string): void {
    const input = root().querySelector<HTMLInputElement & { _flatpickr: { setDate: (date: string, notify: boolean, format: string) => void } }>(selector)!;
    input._flatpickr.setDate(value, true, 'Y-m-d');
    fixture.detectChanges();
  }

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
    localStorage.clear();
  });

  describe('page', () => {
    it('shows the summary', () => {
      open(aDetail({}, {
        hoursThisWeek: 212.75,
        alerts: { open: 2, staleShifts: [{ workerName: 'Pedro Gomez', since: '2026-12-01T12:00:00', workplaceName: 'Main office' }] },
        audit: Array.from({ length: 6 }, (_, i) => ({
          id: i, at: '2026-12-01T12:00:00', actor: null, action: `ACTION_${i}`, companyId: 7, companyName: 'Acme LLC', target: null, reason: null, details: null
        })),
      }));
      expect(root().querySelector('h1')!.textContent).toBe('Acme LLC');
      expect(text()).toContain('12 of 50');
      expect(text()).toContain('212.75');
      expect(text()).toContain('Ends in 6789');
      expect(text()).toContain('ana@acme.test');
      expect(text()).toContain('2 alerts wait');
      expect(text()).toContain('Pedro Gomez');
      expect(root().querySelectorAll('section[aria-labelledby=company-latest] li').length).toBe(5);
    });

    it('says why it is suspended', () => {
      open(aDetail({ suspendedAt: '2026-12-01T12:00:00', suspendedReason: 'Did not pay' }));
      expect(text()).toContain('Reason: Did not pay');
      expect(button('Suspend')).toBeUndefined();
      expect(button('Reactivate')).toBeDefined();
    });

    it('has a tab for each part, in the address', () => {
      open(aDetail({}, { notes: [{ id: 1, at: '2026-12-01T12:00:00', adminEmail: 'owner@example.test', text: 'Called' }] }), 'notes');
      const tabs = Array.from(root().querySelectorAll('nav a'));
      expect(tabs.map(tab => tab.textContent)).toEqual(['Summary', 'Subscription', 'People', 'Activity', 'Notes1']);
      expect(tabs.filter(tab => tab.getAttribute('aria-current') === 'page').map(tab => tab.textContent)).toEqual(['Notes1']);
      expect(root().querySelector('app-company-notes')).not.toBeNull();
      query.next(convertToParamMap({ tab: 'activity' }));
      fixture.detectChanges();
      expect(call('GET', 'audit').request.params.get('companyId')).toBe('7');
      query.next(convertToParamMap({ tab: 'people' }));
      fixture.detectChanges();
      expect(call('POST', 'users/search').request.body.companyId).toBe(7);
      query.next(convertToParamMap({ tab: 'subscription' }));
      fixture.detectChanges();
      call('GET', 'companies/7/subscription');
      query.next(convertToParamMap({ tab: 'nothing' }));
      fixture.detectChanges();
      expect(root().querySelector('app-company-summary')).not.toBeNull();
    });

    it('says when it does not exist', async () => {
      create();
      call('GET', 'companies/7').flush({ message: 'x' }, { status: 404, statusText: 'x' });
      await settle();
      expect(root().querySelector('h1')!.textContent).toBe('Company not found');
    });

    for (const id of ['abc', '-1', '0', '1.5', '7/suspend']) {
      it(`asks nothing about the number ${id}`, () => {
        create(id);
        expect(text()).toContain('Company not found');
      });
    }

    it('shows only the company of the address', () => {
      open();
      params.next(convertToParamMap({ id: '8' }));
      fixture.detectChanges();
      expect(text()).not.toContain('Acme LLC');
      call('GET', 'companies/8').flush(aDetail({ id: 8, name: 'Other' }));
      fixture.detectChanges();
      expect(root().querySelector('h1')!.textContent).toBe('Other');
    });

    it('can try again', async () => {
      create();
      call('GET', 'companies/7').flush({ message: 'Try later.' }, { status: 500, statusText: 'x' });
      await settle();
      expect(root().querySelector('[role=alert]')!.textContent).toContain('Try later.');
      click('Try again');
      answer(aDetail());
      expect(root().querySelector('h1')!.textContent).toBe('Acme LLC');
    });

    it('keeps what it shows when it cannot be read again', async () => {
      open();
      fixture.componentInstance.load();
      call('GET', 'companies/7').flush({ message: 'Try later.' }, { status: 500, statusText: 'x' });
      await settle();
      expect(root().querySelector('h1')!.textContent).toBe('Acme LLC');
      expect(notifications.error).toHaveBeenCalledOnceWith('Try later.');
    });
  });

  describe('actions', () => {
    it('suspends with a reason and the typed name, and reactivates', () => {
      open();
      click('Suspend');
      expect(text()).toContain('cannot sign in');
      expect(text()).toContain('Stripe subscription is not touched');
      type('#confirm-reason', 'Did not pay');
      expect(confirm().disabled).toBeTrue();
      type('#confirm-name', 'Acme');
      expect(confirm().disabled).toBeTrue();
      type('#confirm-name', 'Acme LLC');
      confirm().click();
      fixture.detectChanges();
      const request = call('POST', 'companies/7/suspend');
      expect(request.request.body).toEqual({ reason: 'Did not pay' });
      expect(confirm().disabled).toBeTrue();
      request.flush(null);
      fixture.detectChanges();
      expect(root().querySelector('app-confirm-dialog')).toBeNull();
      expect(notifications.success).toHaveBeenCalledOnceWith('Acme LLC is suspended');
      answer(aDetail({ suspendedAt: '2026-12-03T12:00:00', suspendedReason: 'Did not pay' }));
      click('Reactivate');
      type('#confirm-reason', 'Paid');
      confirm().click();
      const back = call('POST', 'companies/7/reactivate');
      expect(back.request.body).toEqual({ reason: 'Paid' });
      back.flush(null);
      answer(aDetail());
    });

    it('is sent once', () => {
      open();
      click('Suspend');
      type('#confirm-reason', 'Did not pay');
      type('#confirm-name', 'Acme LLC');
      confirm().click();
      confirm().click();
      expect(http.match(req => req.method === 'POST').length).toBe(1);
    });

    it('shows why it failed, without closing', async () => {
      open();
      click('Suspend');
      type('#confirm-reason', 'Did not pay');
      type('#confirm-name', 'Acme LLC');
      confirm().click();
      call('POST', 'companies/7/suspend').flush({ message: 'Already suspended.' }, { status: 409, statusText: 'x' });
      await settle();
      expect(root().querySelector('app-confirm-dialog [role=alert]')!.textContent).toContain('Already suspended.');
      expect(root().querySelector<HTMLTextAreaElement>('#confirm-reason')!.value).toBe('Did not pay');
      expect(confirm().disabled).toBeFalse();
      expect(notifications.success).not.toHaveBeenCalled();
    });

    it('closes without doing anything', () => {
      open();
      click('Suspend');
      click('Cancel');
      expect(root().querySelector('app-confirm-dialog')).toBeNull();
    });

    it('edits the details, and leaves the EIN alone when it is empty', () => {
      open();
      click('Edit details');
      expect(root().querySelector<HTMLInputElement>('#edit-ein')!.value).toBe('');
      type('#edit-name', '   ');
      type('#confirm-reason', 'Moved');
      expect(confirm().disabled).toBeTrue();
      type('#edit-name', ' Acme Inc ');
      type('#edit-phone', ' 305 ');
      confirm().click();
      const request = call('PUT', 'companies/7');
      expect(request.request.body).toEqual({ companyName: 'Acme Inc', address: '1 Main St', phoneNumber: '305', ein: null, reason: 'Moved' });
      request.flush(null);
      answer(aDetail({ name: 'Acme Inc' }));
      expect(root().querySelector('h1')!.textContent).toBe('Acme Inc');
    });

    it('changes the EIN when it is written', () => {
      open();
      click('Edit details');
      type('#edit-ein', ' 12-3456789 ');
      type('#confirm-reason', 'Wrong EIN');
      confirm().click();
      expect(call('PUT', 'companies/7').request.body.ein).toBe('12-3456789');
    });

    it('gives free access until today or later', () => {
      open();
      expect(button('End free access')).toBeUndefined();
      click('Free access');
      type('#confirm-reason', 'Partner');
      expect(confirm().disabled).toBeTrue();
      pickDate('#free-until', addDays(TODAY, -1));
      expect(confirm().disabled).toBeTrue();
      expect(text()).toContain('Choose today or a later day.');
      pickDate('#free-until', TODAY);
      confirm().click();
      const request = call('PUT', 'companies/7/free-access');
      expect(request.request.body).toEqual({ until: TODAY, reason: 'Partner' });
      request.flush(null);
      answer(aDetail({ freeAccessUntil: TODAY }));
      expect(text()).toContain('Free until');
    });

    it('ends free access', () => {
      open(aDetail({ freeAccessUntil: addDays(TODAY, 9) }));
      click('End free access');
      type('#confirm-reason', 'They pay now');
      confirm().click();
      expect(call('PUT', 'companies/7/free-access').request.body).toEqual({ until: null, reason: 'They pay now' });
    });
  });

  describe('view as company', () => {
    it('starts the read-only view with the answer', () => {
      open();
      const navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
      click('View as company');
      expect(text()).toContain('Nothing can be changed or downloaded');
      type('#confirm-reason', 'Ticket 12');
      confirm().click();
      const request = call('POST', 'companies/7/view-as');
      expect(request.request.body).toEqual({ reason: 'Ticket 12' });
      expect(request.request.headers.get('Authorization')).toBe('Bearer opaque');
      request.flush({ token: 'view', expiresAt: inMinutes(30), companyId: 7, companyName: 'Acme LLC', adminName: 'Ana Ruiz' });
      expect(TestBed.inject(AuthService).viewAs()?.companyId).toBe(7);
      expect(navigate).toHaveBeenCalledOnceWith(['/admin/dashboard']);
      expect(localStorage.getItem('auth_token')).toBeNull();
    });

    it('needs a reason', () => {
      open();
      click('View as company');
      expect(confirm().disabled).toBeTrue();
      root().querySelector('app-confirm-dialog form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      fixture.detectChanges();
      expect(text()).toContain('Write the reason.');
    });

    it('is not possible without an active administrator', () => {
      open(aDetail({}, { administrators: [{ id: 1, fullName: 'Ana', email: 'ana@acme.test', active: false, createdAt: null, lastLoginAt: null }] }));
      click('View as company');
      type('#confirm-reason', 'Ticket 12');
      expect(confirm().disabled).toBeTrue();
      expect(text()).toContain('nobody to view it as');
    });

    it('starts nothing when the server refuses', async () => {
      open();
      click('View as company');
      type('#confirm-reason', 'Ticket 12');
      confirm().click();
      call('POST', 'companies/7/view-as').flush({ code: 'NO_ADMIN', message: 'It has no active administrator.' }, { status: 409, statusText: 'x' });
      await settle();
      expect(text()).toContain('It has no active administrator.');
      expect(TestBed.inject(AuthService).viewAs()).toBeNull();
      expect(sessionStorage.getItem('view_as_token')).toBeNull();
    });
  });
});
