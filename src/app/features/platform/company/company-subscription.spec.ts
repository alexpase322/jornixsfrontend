import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { PlatformCompany, PlatformSubscription } from '../../../core/models/platform.models';
import { NotificationService } from '../../../core/services/notification';
import { addDays, companyToday } from '../shared/format';
import { aDetail, aSubscription } from '../testing/fixtures';
import { CompanySubscriptionComponent } from './company-subscription';

const TODAY = companyToday(null);

describe('CompanySubscriptionComponent', () => {
  let fixture: ComponentFixture<CompanySubscriptionComponent>;
  let http: HttpTestingController;
  let notifications: jasmine.SpyObj<NotificationService>;
  let changed: number;

  const root = (): HTMLElement => fixture.nativeElement;
  const text = () => root().textContent!;
  const labels = () => Array.from(root().querySelectorAll('button')).map(found => found.textContent!.trim());
  const confirm = () => root().querySelector<HTMLButtonElement>('app-confirm-dialog button[type=submit]')!;

  function call(method: string, path: string): TestRequest {
    return http.expectOne(req => req.method === method && req.url === `${environment.apiUrl}/platform/${path}`);
  }

  async function settle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  function create(company: Partial<PlatformCompany> = {}): void {
    fixture = TestBed.createComponent(CompanySubscriptionComponent);
    fixture.componentRef.setInput('detail', aDetail(company));
    fixture.componentInstance.changed.subscribe(() => changed++);
    fixture.detectChanges();
  }

  function open(subscription: Partial<PlatformSubscription> = {}, company: Partial<PlatformCompany> = {}): void {
    create(company);
    call('GET', 'companies/7/subscription').flush(aSubscription(subscription));
    fixture.detectChanges();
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

  function pickDate(value: string): void {
    const input = root().querySelector<HTMLInputElement & { _flatpickr: { setDate: (date: string, notify: boolean, format: string) => void } }>('#trial-until')!;
    input._flatpickr.setDate(value, true, 'Y-m-d');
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

  it('shows what Stripe has', () => {
    open({
      invoices: [
        { id: 'in_1', number: 'A-1', date: '2026-11-20T12:00:00', amount: 49, currency: 'usd', status: 'paid', hostedUrl: 'https://invoice.stripe.com/i/1' },
        { id: 'in_2', number: null, date: null, amount: 49, currency: 'usd', status: 'open', hostedUrl: 'javascript:alert(1)' },
      ]
    });
    expect(text()).toContain('$49.00 per month');
    expect(text()).toContain('12/20/2026');
    expect(text()).not.toContain('Sync to use what Stripe has');
    expect(Array.from(root().querySelectorAll('a')).map(link => link.getAttribute('href')))
      .toEqual(['https://dashboard.stripe.com/subscriptions/sub_1', 'https://invoice.stripe.com/i/1']);
  });

  it('says that the invoices could not be read, not that there are none', () => {
    open();
    expect(text()).toContain('No invoices.');
    click('Sync with Stripe');
    confirm().click();
    call('POST', 'companies/7/subscription/sync').flush(aSubscription({ error: 'The invoices could not be read.' }));
    fixture.detectChanges();
    expect(text()).toContain('The invoices could not be read.');
    expect(text()).not.toContain('No invoices.');
  });

  it('does not follow an address that is not secure', () => {
    open({ dashboardUrl: 'javascript:alert(1)' });
    expect(root().querySelector('a')).toBeNull();
  });

  it('says when there is none: it can only be linked', () => {
    open({ linked: false, status: null }, { stripeCustomerId: null, stripeSubscriptionId: null, subscriptionStatus: null });
    expect(text()).toContain('no Stripe subscription linked');
    expect(text()).toContain('Nobody in it can sign in');
    expect(labels()).toEqual(['Link a subscription']);
  });

  it('says when Stripe does not answer, and what Jornixs knows', () => {
    open({ available: false, status: null, error: 'Timeout' });
    expect(text()).toContain('Stripe could not be read. Timeout');
    expect(text()).toContain('cus_1');
    expect(labels()).toEqual(['Try again', 'Link another subscription']);
    click('Try again');
    call('GET', 'companies/7/subscription').flush(aSubscription());
    fixture.detectChanges();
    expect(labels()).toContain('Sync with Stripe');
  });

  it('can try again when the request fails', async () => {
    create();
    call('GET', 'companies/7/subscription').flush({ message: 'Try later.' }, { status: 500, statusText: 'x' });
    await settle();
    expect(root().querySelector('[role=alert]')!.textContent).toContain('Try later.');
    click('Try again');
    call('GET', 'companies/7/subscription').flush(aSubscription());
    fixture.detectChanges();
    expect(root().querySelector('[role=alert]')).toBeNull();
  });

  it('says when Jornixs and Stripe differ', () => {
    open({ status: 'past_due' });
    expect(text()).toContain('Jornixs has Active, Growth. Stripe has Past due, Growth.');
  });

  it('offers what can be done in each status', () => {
    const offered = (changes: Partial<PlatformSubscription>) => fixture.componentInstance.actions(aSubscription(changes)).map(item => item.kind);
    open();
    expect(offered({})).toEqual(['sync', 'change-plan', 'cancel']);
    expect(offered({ status: 'past_due' })).toEqual(['sync', 'change-plan', 'cancel']);
    expect(offered({ status: 'trialing' })).toEqual(['sync', 'change-plan', 'extend-trial', 'cancel']);
    expect(offered({ cancelAtPeriodEnd: true })).toEqual(['sync', 'change-plan', 'resume']);
    expect(offered({ status: 'canceled' })).toEqual(['sync']);
    expect(offered({ available: false })).toEqual([]);
    expect(offered({ linked: false })).toEqual([]);
  });

  it('syncs without a reason, and shows the answer without asking again', () => {
    open({ status: 'canceled' });
    click('Sync with Stripe');
    expect(root().querySelector('#confirm-reason')).toBeNull();
    confirm().click();
    const request = call('POST', 'companies/7/subscription/sync');
    expect(request.request.body).toEqual({});
    request.flush(aSubscription({ planName: 'Scale' }));
    fixture.detectChanges();
    expect(root().querySelector('app-confirm-dialog')).toBeNull();
    expect(text()).toContain('Scale');
    expect(changed).toBe(1);
    expect(notifications.success).toHaveBeenCalledOnceWith('Synced with Stripe');
  });

  it('changes the plan to another one, with a warning when it is too small', () => {
    open();
    click('Change plan');
    expect(text()).toContain('prorates');
    call('GET', 'plans').flush([
      { priceId: 'price_growth', name: 'Growth', interval: 'month', amount: 49, workerLimit: 50 },
      { priceId: 'price_small', name: 'Entrepreneur', interval: 'month', amount: 19, workerLimit: 10 },
      { priceId: 'price_scale', name: 'Scale', interval: 'year', amount: 990, workerLimit: null },
    ]);
    fixture.detectChanges();
    const options = Array.from(root().querySelectorAll('option')).map(option => option.textContent!.trim());
    expect(options).toEqual(['Choose a plan', 'Entrepreneur, $19.00 per month, up to 10 workers', 'Scale, $990.00 per year, no limit of workers']);
    type('#confirm-reason', 'They asked');
    expect(confirm().disabled).toBeTrue();
    type('#new-plan', 'price_small', 'change');
    expect(text()).toContain('12 workers and Entrepreneur allows 10');
    type('#new-plan', 'price_scale', 'change');
    expect(text()).not.toContain('it cannot invite more');
    confirm().click();
    const request = call('POST', 'companies/7/subscription/change-plan');
    expect(request.request.body).toEqual({ priceId: 'price_scale', reason: 'They asked' });
    request.flush(aSubscription({ priceId: 'price_scale', planName: 'Scale' }));
  });

  it('cannot change the plan when the plans are not known', async () => {
    open();
    click('Change plan');
    call('GET', 'plans').flush({ message: 'No plans.' }, { status: 500, statusText: 'x' });
    await settle();
    type('#confirm-reason', 'They asked');
    expect(text()).toContain('No plans.');
    expect(confirm().disabled).toBeTrue();
  });

  it('cancels at the end of the period, typing the name, and resumes', () => {
    open();
    click('Cancel');
    expect(root().querySelector('app-confirm-dialog')!.textContent).toContain('12/20/2026');
    type('#confirm-reason', 'They leave');
    expect(confirm().disabled).toBeTrue();
    type('#confirm-name', 'Acme LLC');
    confirm().click();
    const request = call('POST', 'companies/7/subscription/cancel');
    expect(request.request.body).toEqual({ reason: 'They leave' });
    request.flush(aSubscription({ cancelAtPeriodEnd: true }));
    fixture.detectChanges();
    expect(text()).toContain('it ends on 12/20/2026');
    click('Resume');
    type('#confirm-reason', 'They stay');
    confirm().click();
    const back = call('POST', 'companies/7/subscription/resume');
    expect(back.request.body).toEqual({ reason: 'They stay' });
    back.flush(aSubscription());
    fixture.detectChanges();
    expect(labels()).toContain('Cancel');
    expect(changed).toBe(2);
  });

  it('extends the trial to a later day, 60 days at most', () => {
    const trialEnd = addDays(TODAY, 5);
    open({ status: 'trialing', trialEnd: `${trialEnd}T12:00:00` }, { subscriptionStatus: 'TRIALING' });
    click('Extend trial');
    type('#confirm-reason', 'They need time');
    for (const day of [addDays(TODAY, -1), TODAY, trialEnd, addDays(TODAY, 61)]) {
      pickDate(day);
      expect(confirm().disabled).withContext(day).toBeTrue();
      expect(text()).toContain('Choose a day in that range.');
    }
    pickDate(addDays(TODAY, 60));
    expect(confirm().disabled).toBeFalse();
    pickDate(addDays(TODAY, 6));
    confirm().click();
    const request = call('POST', 'companies/7/subscription/extend-trial');
    expect(request.request.body).toEqual({ until: addDays(TODAY, 6), reason: 'They need time' });
    request.flush(aSubscription());
  });

  it('links a subscription by its id', async () => {
    open();
    click('Link another subscription');
    expect(text()).toContain('instead of sub_1');
    type('#confirm-reason', 'Paid twice');
    for (const id of ['', 'cus_1', 'sub_', 'sub_1/../2', 'sub_1?x']) {
      type('#subscription-id', id);
      expect(confirm().disabled).withContext(id).toBeTrue();
    }
    type('#subscription-id', ' sub_2Ab ');
    confirm().click();
    const request = call('POST', 'companies/7/subscription/link');
    expect(request.request.body).toEqual({ subscriptionId: 'sub_2Ab', reason: 'Paid twice' });
    request.flush({ message: 'It belongs to another company.' }, { status: 409, statusText: 'x' });
    await settle();
    expect(root().querySelector('app-confirm-dialog [role=alert]')!.textContent).toContain('It belongs to another company.');
    expect(changed).toBe(0);
    expect(notifications.success).not.toHaveBeenCalled();
  });
});
