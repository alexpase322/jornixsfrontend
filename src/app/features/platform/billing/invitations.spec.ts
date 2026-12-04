import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PlatformInvitation, PlatformPlan } from '../../../core/models/platform.models';
import { NotificationService } from '../../../core/services/notification';
import { addDays, companyToday } from '../shared/format';
import { anInvitation } from '../testing/fixtures';
import { TestPage } from '../testing/page';
import { InvitationsComponent } from './invitations';

const TODAY = companyToday(null);
const GROWTH = 'Growth, $49.00 per month, up to 50 workers';
const PLANS: PlatformPlan[] = [
  { priceId: 'price_growth', name: 'Growth', interval: 'month', amount: 49, workerLimit: 50 },
  { priceId: 'price_corporate', name: 'Corporate', interval: 'year', amount: 710, workerLimit: null },
];

describe('InvitationsComponent', () => {
  let http: HttpTestingController;
  let page: TestPage;
  let notifications: jasmine.SpyObj<NotificationService>;

  beforeEach(() => {
    notifications = jasmine.createSpyObj('NotificationService', ['success', 'error']);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: NotificationService, useValue: notifications }]
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(InvitationsComponent);
    fixture.detectChanges();
    page = new TestPage(fixture, http);
  });

  afterEach(() => http.verify());

  function answer(rows: PlatformInvitation[] = [anInvitation()]): void {
    page.answer('GET', 'invitations', rows);
  }

  it('lists them', () => {
    answer([
      anInvitation(),
      anInvitation({ id: 10, email: 'paid@shop.test', paid: true, freeAccessUntil: null, expired: true }),
      anInvitation({ id: 11, email: 'used@shop.test', emailInUse: true, planName: null, freeAccessUntil: null }),
    ]);
    const [free, paid, used] = page.rows();
    expect(free).toContain('Free until 01/31/2027');
    expect(free).not.toContain('Expired');
    expect(paid).toContain('Subscribed');
    expect(paid).toContain('Expired');
    expect(used).toContain('Somebody already uses this e-mail');
  });

  it('does not offer to cancel a paid one', () => {
    answer([anInvitation({ paid: true })]);
    expect(page.all('tbody button').map(button => button.textContent!.trim())).toEqual(['Resend']);
  });

  it('says when there are none', () => {
    answer([]);
    expect(page.text).toContain('No invitation is waiting.');
  });

  it('resends one, with the reason, and reads the list again', () => {
    answer();
    page.click('Resend');
    expect(page.dialog!.textContent).toContain('new@shop.test');
    expect(page.confirm.disabled).toBeTrue();
    page.type('#confirm-reason', ' They lost it ');
    page.confirm.click();
    expect(page.answer('POST', 'invitations/9/resend', null).request.body).toEqual({ reason: 'They lost it' });
    expect(notifications.success).toHaveBeenCalledOnceWith('Invitation sent to new@shop.test');
    expect(page.dialog).toBeNull();
    answer([anInvitation({ expiresAt: '2026-12-30T12:00:00' })]);
    expect(page.text).toContain('12/30/2026');
  });

  it('warns that the e-mail is already used', () => {
    answer([anInvitation({ emailInUse: true })]);
    page.click('Resend');
    expect(page.dialog!.textContent).toContain('it cannot register a company');
  });

  it('cancels a free one', () => {
    answer();
    page.click('Cancel');
    page.type('#confirm-reason', 'Wrong address');
    expect(page.confirm.classList).toContain('ui-btn-danger');
    page.confirm.click();
    expect(page.answer('POST', 'invitations/9/cancel', null).request.body).toEqual({ reason: 'Wrong address' });
    answer([]);
    expect(page.text).toContain('No invitation is waiting.');
  });

  it('shows why the server refuses, and nothing else happens', async () => {
    answer();
    page.click('Cancel');
    page.type('#confirm-reason', 'Wrong address');
    page.confirm.click();
    await page.refuse('POST', 'invitations/9/cancel', 'It was paid.', 409, 'PAID_INVITATION');
    expect(page.dialog!.querySelector('[role=alert]')!.textContent).toContain('It was paid.');
    expect(notifications.success).not.toHaveBeenCalled();
    expect(page.confirm.disabled).toBeFalse();
  });

  it('sends only once', () => {
    answer();
    page.click('Resend');
    page.type('#confirm-reason', 'They lost it');
    page.confirm.click();
    page.dialog!.querySelector('form')!.dispatchEvent(new Event('submit'));
    page.answer('POST', 'invitations/9/resend', null);
    answer([]);
  });

  it('can try again', async () => {
    await page.refuse('GET', 'invitations', 'Try later.', 500);
    expect(page.root.querySelector('[role=alert]')!.textContent).toContain('Try later.');
    page.click('Try again');
    answer([]);
    expect(page.root.querySelector('[role=alert]')).toBeNull();
  });

  describe('of a free company', () => {
    beforeEach(() => {
      answer([]);
      page.click('Invite a company');
    });

    it('asks the address, the plan, the last free day and the reason', () => {
      page.answer('GET', 'plans', PLANS);
      expect(page.all<HTMLOptionElement>('#invite-plan option').map(option => option.text))
        .toEqual(['Choose a plan', GROWTH, 'Corporate, $710.00 per year, no limit of workers']);
      const until = addDays(TODAY, 30);
      page.type('#confirm-reason', 'Pilot');
      page.type('#invite-email', 'boss@shop.test');
      expect(page.confirm.disabled).toBeTrue();
      page.choose('#invite-plan', GROWTH);
      expect(page.confirm.disabled).toBeTrue();
      page.pickDate('#invite-until', until);
      expect(page.confirm.disabled).toBeFalse();
      page.confirm.click();
      expect(page.answer('POST', 'invitations', null).request.body)
        .toEqual({ email: 'boss@shop.test', priceId: 'price_growth', freeAccessUntil: until, reason: 'Pilot' });
      expect(notifications.success).toHaveBeenCalledOnceWith('Invitation sent to boss@shop.test');
      answer();
      expect(page.rows().length).toBe(1);
    });

    it('does not take a wrong address nor a day that is over', () => {
      page.answer('GET', 'plans', PLANS);
      page.type('#confirm-reason', 'Pilot');
      page.choose('#invite-plan', GROWTH);
      page.pickDate('#invite-until', addDays(TODAY, -1));
      page.type('#invite-email', 'boss@shop.test');
      expect(page.text).toContain('Choose today or a later day.');
      expect(page.confirm.disabled).toBeTrue();
      page.pickDate('#invite-until', TODAY);
      expect(page.confirm.disabled).toBeFalse();
      page.type('#invite-email', 'boss');
      expect(page.confirm.disabled).toBeTrue();
    });

    it('keeps what was written when the server refuses', async () => {
      page.answer('GET', 'plans', PLANS);
      page.type('#confirm-reason', 'Pilot');
      page.choose('#invite-plan', GROWTH);
      page.pickDate('#invite-until', TODAY);
      page.type('#invite-email', 'ana@acme.test');
      page.confirm.click();
      await page.refuse('POST', 'invitations', 'Somebody uses this e-mail.', 409, 'EMAIL_IN_USE');
      expect(page.dialog!.querySelector('[role=alert]')!.textContent).toContain('Somebody uses this e-mail.');
      expect(page.root.querySelector<HTMLInputElement>('#invite-email')!.value).toBe('ana@acme.test');
    });

    it('cannot go on without the plans', async () => {
      await page.refuse('GET', 'plans', 'Try later.', 500);
      expect(page.dialog!.textContent).toContain('Try later.');
      expect(page.confirm.disabled).toBeTrue();
    });
  });
});
