import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { UnlinkedSubscription } from '../../../core/models/platform.models';
import { NotificationService } from '../../../core/services/notification';
import { anUnlinked } from '../testing/fixtures';
import { TestPage } from '../testing/page';
import { UnlinkedComponent } from './unlinked';

describe('UnlinkedComponent', () => {
  let http: HttpTestingController;
  let page: TestPage;
  let notifications: jasmine.SpyObj<NotificationService>;

  beforeEach(() => {
    notifications = jasmine.createSpyObj('NotificationService', ['success', 'error']);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: NotificationService, useValue: notifications }]
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(UnlinkedComponent);
    fixture.detectChanges();
    page = new TestPage(fixture, http);
  });

  afterEach(() => http.verify());

  function answer(items: UnlinkedSubscription[] = [anUnlinked()]): void {
    page.answer('GET', 'stripe/unlinked', { available: true, error: null, items });
  }

  it('lists them', () => {
    answer([anUnlinked(), anUnlinked({ subscriptionId: 'sub_10', status: 'past_due', planName: null })]);
    expect(page.rows()[0]).toContain('paid@shop.test');
    expect(page.rows()[0]).toContain('sub_9');
    expect(page.rows()[1]).toContain('Past due');
    expect(page.rows()[1]).toContain('Unknown');
  });

  it('sends the invitation of the subscription, with the reason', () => {
    answer();
    page.click('Send invitation');
    expect(page.dialog!.textContent).toContain('paid@shop.test');
    expect(page.dialog!.textContent).toContain('sub_9');
    expect(page.confirm.disabled).toBeTrue();
    page.type('#confirm-reason', 'No e-mail arrived');
    page.confirm.click();
    expect(page.answer('POST', 'stripe/unlinked/invite', null).request.body).toEqual({ subscriptionId: 'sub_9', reason: 'No e-mail arrived' });
    expect(notifications.success).toHaveBeenCalledOnceWith('Invitation sent to paid@shop.test');
    answer([]);
    expect(page.text).toContain('Every live subscription belongs to a company or to an invitation.');
  });

  it('cannot invite who has no e-mail', () => {
    answer([anUnlinked({ email: null })]);
    expect(page.labels()).not.toContain('Send invitation');
    expect(page.rows()[0]).toContain('No e-mail in Stripe');
  });

  it('says when Stripe does not answer, not that there are none', () => {
    page.answer('GET', 'stripe/unlinked', { available: false, error: 'Timeout', items: [] });
    expect(page.root.querySelector('[role=alert]')!.textContent).toContain('Stripe could not be read. Timeout');
    expect(page.root.querySelector('table')).toBeNull();
    page.click('Try again');
    answer();
    expect(page.rows().length).toBe(1);
  });

  it('shows why the server refuses', async () => {
    answer();
    page.click('Send invitation');
    page.type('#confirm-reason', 'No e-mail arrived');
    page.confirm.click();
    await page.refuse('POST', 'stripe/unlinked/invite', 'Stripe did not answer.', 502, 'STRIPE_ERROR');
    expect(page.dialog!.querySelector('[role=alert]')!.textContent).toContain('Stripe did not answer.');
    expect(notifications.success).not.toHaveBeenCalled();
  });
});
