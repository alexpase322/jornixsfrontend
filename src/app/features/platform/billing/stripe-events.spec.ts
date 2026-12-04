import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { StripeEventRow } from '../../../core/models/platform.models';
import { NotificationService } from '../../../core/services/notification';
import { anEvent } from '../testing/fixtures';
import { TestPage } from '../testing/page';
import { StripeEventsComponent } from './stripe-events';

const FAILED = anEvent({ status: 'FAILED', error: 'No company has this customer <b>', attempts: 3, companyId: null, companyName: null });

describe('StripeEventsComponent', () => {
  let http: HttpTestingController;
  let page: TestPage;
  let harness: RouterTestingHarness;
  let notifications: jasmine.SpyObj<NotificationService>;

  beforeEach(() => {
    notifications = jasmine.createSpyObj('NotificationService', ['success', 'info', 'error']);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: 'platform/billing', component: StripeEventsComponent }]),
        { provide: NotificationService, useValue: notifications }
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function answer(items: StripeEventRow[] = [anEvent()], at = 0, total = items.length): TestRequest {
    return page.answer('GET', 'stripe-events', { items, page: at, size: 25, total });
  }

  async function open(items: StripeEventRow[] = [anEvent()], query = '', total = items.length): Promise<TestRequest> {
    harness = await RouterTestingHarness.create(`/platform/billing?tab=events${query}`);
    page = new TestPage(harness.fixture, http);
    return answer(items, 0, total);
  }

  const sent = (request: TestRequest) => request.request.params.toString();

  it('shows what Stripe told, and why something failed, as plain text', async () => {
    expect(sent(await open([anEvent({ id: 10 }), FAILED, anEvent({ id: 12, email: null, customerId: null, companyId: null, companyName: null })])))
      .toBe('page=0&size=25');
    expect(page.rows()[0]).toContain('invoice.payment_succeeded');
    expect(page.rows()[0]).toContain('Acme LLC');
    expect(page.rows()[0]).not.toContain('attempts');
    expect(page.rows()[1]).toContain('No company has this customer <b>');
    expect(page.rows()[1]).toContain('3 attempts');
    expect(page.root.querySelector('tbody b')).toBeNull();
    expect(page.all('tbody a').map(link => link.getAttribute('href'))).toEqual(['/platform/companies/7']);
  });

  it('filters by status and keeps it in the address, with the tab', async () => {
    await open();
    page.choose('#event-status', 'Failed');
    expect(sent(answer([]))).toBe('status=FAILED&page=0&size=25');
    expect(page.text).toContain('No event has this status.');
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/platform/billing?tab=events&status=FAILED');
    page.choose('#event-status', 'All');
    expect(sent(answer([]))).toBe('page=0&size=25');
    expect(page.text).toContain('No event has been received from Stripe.');
  });

  it('starts with the status of the address', async () => {
    expect(sent(await open([FAILED], '&status=FAILED'))).toBe('status=FAILED&page=0&size=25');
    expect(page.root.querySelector<HTMLSelectElement>('#event-status')!.value).toBe('FAILED');
  });

  it('does not send a status that does not exist', async () => {
    expect(sent(await open([], '&status=succeeded'))).toBe('page=0&size=25');
  });

  it('only retries what was not processed', async () => {
    await open([anEvent({ id: 10 }), FAILED, anEvent({ id: 13, status: 'IGNORED', error: 'Not ours' })]);
    expect(page.all('tbody tr').map(row => !!row.querySelector('button'))).toEqual([false, true, true]);
  });

  it('retries one and reads the list again', async () => {
    await open([FAILED], '&status=FAILED');
    page.click('Retry');
    expect(page.dialog!.textContent).toContain('evt_11');
    expect(page.root.querySelector('#confirm-reason')).toBeNull();
    page.none('stripe-events/11/retry');
    page.confirm.click();
    expect(page.answer('POST', 'stripe-events/11/retry', anEvent()).request.body).toEqual({});
    expect(page.dialog).toBeNull();
    expect(notifications.success).toHaveBeenCalledOnceWith('Event processed');
    expect(sent(answer([]))).toBe('status=FAILED&page=0&size=25');
  });

  it('says when it fails again, or is ignored', async () => {
    await open([FAILED]);
    page.click('Retry');
    page.confirm.click();
    page.answer('POST', 'stripe-events/11/retry', { ...FAILED, error: 'Still nobody', attempts: 4 });
    expect(notifications.error).toHaveBeenCalledOnceWith('The event failed again: Still nobody');
    expect(notifications.success).not.toHaveBeenCalled();
    answer([FAILED]);
    page.click('Retry');
    page.confirm.click();
    page.answer('POST', 'stripe-events/11/retry', anEvent({ status: 'IGNORED', error: null }));
    expect(notifications.info).toHaveBeenCalledOnceWith('The event was ignored');
    answer([]);
  });

  it('shows in the dialog that Stripe does not answer', async () => {
    await open([FAILED]);
    page.click('Retry');
    page.confirm.click();
    await page.refuse('POST', 'stripe-events/11/retry', 'Stripe did not answer.', 502, 'STRIPE_ERROR');
    expect(page.dialog!.querySelector('[role=alert]')!.textContent).toContain('Stripe did not answer.');
    page.click('Cancel');
    page.click('Retry');
    expect(page.dialog!.querySelector('[role=alert]')).toBeNull();
  });

  it('goes back a page when the last one is empty', async () => {
    await open([FAILED], '', 26);
    page.click('Next');
    answer([], 1, 25);
    expect(sent(answer([FAILED], 0, 25))).toBe('page=0&size=25');
  });

  it('can try again', async () => {
    harness = await RouterTestingHarness.create('/platform/billing?tab=events');
    page = new TestPage(harness.fixture, http);
    await page.refuse('GET', 'stripe-events', 'Try later.', 500);
    expect(page.root.querySelector('[role=alert]')!.textContent).toContain('Try later.');
    page.click('Try again');
    answer();
    expect(page.root.querySelector('[role=alert]')).toBeNull();
  });
});
