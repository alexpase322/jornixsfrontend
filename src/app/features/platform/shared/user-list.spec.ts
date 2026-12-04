import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { PlatformUser } from '../../../core/models/platform.models';
import { NotificationService } from '../../../core/services/notification';
import { aUser } from '../testing/fixtures';
import { userActions } from './user-action';
import { UserListComponent } from './user-list';

describe('UserListComponent', () => {
  let fixture: ComponentFixture<UserListComponent>;
  let http: HttpTestingController;
  let notifications: jasmine.SpyObj<NotificationService>;
  let changed: number;

  const root = (): HTMLElement => fixture.nativeElement;
  const text = () => root().textContent!;
  const confirm = () => root().querySelector<HTMLButtonElement>('app-confirm-dialog button[type=submit]')!;

  function call(method: string, path: string): TestRequest {
    return http.expectOne(req => req.method === method && req.url === `${environment.apiUrl}/platform/${path}`);
  }

  function answer(items: PlatformUser[], page = 0, total = items.length): TestRequest {
    const request = call('POST', 'users/search');
    request.flush({ items, page, size: 25, total });
    fixture.detectChanges();
    return request;
  }

  async function settle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  function open(items: PlatformUser[] = [aUser()], companyId: number | null = 7): TestRequest {
    fixture = TestBed.createComponent(UserListComponent);
    fixture.componentRef.setInput('companyId', companyId);
    fixture.componentInstance.changed.subscribe(() => changed++);
    fixture.detectChanges();
    return answer(items);
  }

  function click(label: string): void {
    const found = Array.from(root().querySelectorAll('button')).find(item => item.textContent!.trim() === label);
    if (!found) {
      throw new Error(`No button "${label}"`);
    }
    found.click();
    fixture.detectChanges();
  }

  function type(selector: string, value: string, event = 'input'): void {
    const input = root().querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event(event));
    fixture.detectChanges();
  }

  beforeEach(() => {
    changed = 0;
    notifications = jasmine.createSpyObj('NotificationService', ['success', 'error']);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: NotificationService, useValue: notifications }]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists the people of the company', () => {
    const request = open([aUser(), aUser({ id: 4, fullName: '', status: 'INVITED', email: 'new@acme.test' }), aUser({ id: 5, role: 'ADMIN', workerType: null })]);
    expect(request.request.body).toEqual({ q: '', companyId: 7, role: 'ALL', status: 'ALL', page: 0, size: 25 });
    expect(text()).toContain('W-2 employee');
    expect(text()).toContain('Not registered yet');
    expect(text()).toContain('Administrator');
    expect(text()).toContain('Not recorded');
    expect(root().querySelector('tbody a')).toBeNull();
  });

  it('lists the people of every company, with theirs', () => {
    expect(open([aUser()], null).request.body.companyId).toBeNull();
    expect(root().querySelector('tbody a')!.getAttribute('href')).toBe('/platform/companies/7');
  });

  it('searches in the body, never in the address', () => {
    open();
    type('#user-search', '  pedro@acme.test ');
    click('Search');
    const request = answer([aUser()]);
    expect(request.request.body.q).toBe('pedro@acme.test');
    expect(request.request.urlWithParams).not.toContain('pedro');
    type('#user-role', 'ADMIN', 'change');
    expect(answer([]).request.body).toEqual({ q: 'pedro@acme.test', companyId: 7, role: 'ADMIN', status: 'ALL', page: 0, size: 25 });
    expect(text()).toContain('No users found.');
    type('#user-status', 'DEACTIVATED', 'change');
    expect(answer([]).request.body.status).toBe('DEACTIVATED');
  });

  it('does not show an earlier answer that arrives late', () => {
    open();
    fixture.componentInstance.search();
    const first = call('POST', 'users/search');
    fixture.componentInstance.search();
    expect(first.cancelled).toBeTrue();
    answer([aUser({ fullName: 'Second' })]);
    expect(text()).toContain('Second');
  });

  it('goes back a page when the last one is empty', () => {
    open();
    fixture.componentInstance.search(1);
    answer([], 1, 25);
    expect(answer([aUser()], 0, 25).request.body.page).toBe(0);
    expect(text()).toContain('1–25 of 25');
  });

  it('can try again', async () => {
    open();
    click('Search');
    call('POST', 'users/search').flush({ message: 'Try later.' }, { status: 500, statusText: 'x' });
    await settle();
    expect(root().querySelector('[role=alert]')!.textContent).toContain('Try later.');
    click('Try again');
    answer([aUser()]);
    expect(root().querySelector('[role=alert]')).toBeNull();
  });

  it('offers only what makes sense for each user', () => {
    expect(userActions({ status: 'ACTIVE', role: 'WORKER' })).toEqual(['password-reset', 'email', 'sign-out-phones', 'deactivate']);
    expect(userActions({ status: 'ACTIVE', role: 'ADMIN' })).toEqual(['password-reset', 'email', 'deactivate']);
    expect(userActions({ status: 'INVITED', role: 'WORKER' })).toEqual(['resend-invitation', 'email']);
    expect(userActions({ status: 'DEACTIVATED', role: 'WORKER' })).toEqual(['activate', 'email']);
  });

  const actions: [string, string, Partial<PlatformUser>][] = [
    ['Send password reset', 'password-reset', {}],
    ['Sign out phones', 'sign-out-phones', {}],
    ['Deactivate', 'deactivate', {}],
    ['Activate', 'activate', { status: 'DEACTIVATED' }],
    ['Resend invitation', 'resend-invitation', { status: 'INVITED' }],
  ];
  for (const [label, path, user] of actions) {
    it(`${label}: asks the reason, does it and reads the list again`, () => {
      open([aUser(user)]);
      click('Manage');
      click(label);
      expect(confirm().disabled).toBeTrue();
      type('#confirm-reason', 'They asked');
      confirm().click();
      const request = call('POST', `users/3/${path}`);
      expect(request.request.body).toEqual({ reason: 'They asked' });
      request.flush(null);
      fixture.detectChanges();
      expect(root().querySelector('app-confirm-dialog')).toBeNull();
      expect(notifications.success).toHaveBeenCalledTimes(1);
      expect(changed).toBe(1);
      answer([aUser(user)]);
    });
  }

  it('corrects the case of an e-mail', () => {
    open([aUser({ email: 'Pedro@acme.test' })]);
    click('Manage');
    click('Change e-mail');
    type('#confirm-reason', 'Typed in capitals');
    type('#new-email', 'pedro@acme.test');
    expect(text()).not.toContain('It is the e-mail they have now.');
    confirm().click();
    expect(call('PUT', 'users/3/email').request.body).toEqual({ email: 'pedro@acme.test', reason: 'Typed in capitals' });
  });

  it('changes the e-mail to another valid one', () => {
    open();
    click('Manage');
    click('Change e-mail');
    type('#confirm-reason', 'They asked');
    for (const email of ['', 'nothing', 'PEDRO@acme.test']) {
      type('#new-email', email);
      expect(confirm().disabled).withContext(email).toBeTrue();
    }
    type('#new-email', 'pedro.new@acme.test');
    confirm().click();
    const request = call('PUT', 'users/3/email');
    expect(request.request.body).toEqual({ email: 'pedro.new@acme.test', reason: 'They asked' });
    request.flush(null);
    answer([aUser({ email: 'pedro.new@acme.test' })]);
    expect(text()).toContain('pedro.new@acme.test');
  });

  it('shows why the server refuses: the last administrator', async () => {
    open([aUser({ role: 'ADMIN' })]);
    click('Manage');
    click('Deactivate');
    type('#confirm-reason', 'They asked');
    confirm().click();
    call('POST', 'users/3/deactivate').flush({ code: 'LAST_ADMIN', message: 'It is the only administrator.' }, { status: 409, statusText: 'x' });
    await settle();
    expect(root().querySelector('app-confirm-dialog [role=alert]')!.textContent).toContain('It is the only administrator.');
    expect(changed).toBe(0);
  });

  it('opens the actions of one user at a time', () => {
    open([aUser(), aUser({ id: 4, fullName: 'Second' })]);
    const buttons = () => Array.from(root().querySelectorAll<HTMLButtonElement>('button[aria-expanded]'));
    buttons()[0].click();
    fixture.detectChanges();
    buttons()[1].click();
    fixture.detectChanges();
    expect(buttons().map(found => found.getAttribute('aria-expanded'))).toEqual(['false', 'true']);
    expect(root().querySelector('#user-actions-4')).not.toBeNull();
    expect(root().querySelector('#user-actions-3')).toBeNull();
  });
});
