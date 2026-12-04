import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { PaymentRow, PaymentTotal } from '../../../core/models/platform.models';
import { aCompany, aPayment } from '../testing/fixtures';
import { TestPage } from '../testing/page';
import { PlatformBillingComponent } from './billing';

describe('PlatformBillingComponent', () => {
  let http: HttpTestingController;
  let router: Router;
  let page: TestPage;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: 'platform/billing', component: PlatformBillingComponent }])]
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => http.verify());

  async function open(query = ''): Promise<void> {
    harness = await RouterTestingHarness.create(`/platform/billing${query}`);
    page = new TestPage(harness.fixture, http);
  }

  function answer(items: PaymentRow[] = [aPayment()], totals: PaymentTotal[] = [], at = 0, total = items.length): TestRequest {
    return page.answer('GET', 'payments', { items, page: at, size: 25, total, totals });
  }

  async function openPayments(query = ''): Promise<void> {
    await open(query);
    page.answer('GET', 'companies', [aCompany()]);
  }

  async function settled(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const sent = (request: TestRequest) => request.request.params.toString();
  const active = () => page.all('.ui-tab[aria-current=page]').map(tab => tab.textContent!.trim());

  describe('tabs', () => {
    // Where the overview sends
    const tabs: [string, string, string][] = [
      ['', 'payments', 'Payments'],
      ['?tab=payments', 'payments', 'Payments'],
      ['?tab=invitations', 'invitations', 'Invitations'],
      ['?tab=unlinked', 'stripe/unlinked', 'Paid without account'],
      ['?tab=events', 'stripe-events', 'Stripe events'],
      ['?tab=nothing', 'payments', 'Payments'],
    ];
    for (const [query, path, label] of tabs) {
      it(`"${query}" opens ${label}`, async () => {
        await open(query);
        if (path === 'payments') {
          page.answer('GET', 'companies', []);
        }
        page.call('GET', path);
        expect(active()).toEqual([label]);
      });
    }

    it('filters belong to their tab', async () => {
      await openPayments('?status=failed');
      answer();
      page.click('Stripe events');
      await settled();
      expect(router.url).toBe('/platform/billing?tab=events');
      expect(sent(page.call('GET', 'stripe-events'))).toBe('page=0&size=25');
      page.click('Payments');
      await settled();
      expect(router.url).toBe('/platform/billing');
      page.call('GET', 'companies');
      expect(sent(page.call('GET', 'payments'))).toBe('page=0&size=25');
    });

    it('the open tab keeps its filters when it is clicked', async () => {
      await openPayments('?status=failed');
      answer();
      page.click('Payments');
      await settled();
      expect(router.url).toBe('/platform/billing?status=failed');
    });
  });

  describe('payments', () => {
    it('lists them with their company, and what they add up to', async () => {
      await openPayments();
      const request = answer(
        [aPayment(), aPayment({ id: 2, status: 'failed', companyId: null, companyName: null }), aPayment({ id: 3, status: 'trial_started', amount: 0 })],
        [{ currency: 'USD', succeeded: 98, failed: 49 }, { currency: 'eur', succeeded: 10, failed: 0 }]);
      expect(sent(request)).toBe('page=0&size=25');
      const tiles = page.all('app-stat-tile').map(tile => tile.textContent!);
      expect(tiles[0]).toContain('Received, USD$98.00');
      expect(tiles[1]).toContain('Failed, USD$49.00');
      expect(tiles[2]).toContain('Received, EUR€10.00');
      expect(page.all('app-stat-tile .ui-stat').map(tile => tile.classList.contains('!border-amber-400/40'))).toEqual([false, true, false, false]);
      expect(page.rows()[1]).toContain('Unknown');
      expect(page.rows()[2]).toContain('Trial started');
    });

    it('filters, and keeps the filters in the address with the tab', async () => {
      await openPayments('?tab=payments');
      answer();
      page.choose('#payment-status', 'Failed');
      answer();
      page.choose('#filter-company', 'Acme LLC');
      answer();
      page.pickDate('#payment-from', '2026-11-01');
      answer();
      page.pickDate('#payment-to', '2026-11-30');
      expect(sent(answer([]))).toBe('status=failed&companyId=7&from=2026-11-01&to=2026-11-30&page=0&size=25');
      expect(page.text).toContain('No payment matches these filters.');
      await settled();
      expect(router.url).toBe('/platform/billing?tab=payments&status=failed&companyId=7&from=2026-11-01&to=2026-11-30');
      page.click('Clear filters');
      expect(sent(answer([]))).toBe('page=0&size=25');
      expect(page.text).toContain('No payments recorded.');
    });

    it('starts with the filters of the address, but not with what is not valid', async () => {
      await openPayments('?status=trial_started&companyId=7&from=2026-11-01&to=2026-99-99');
      expect(sent(answer())).toBe('status=trial_started&companyId=7&from=2026-11-01&page=0&size=25');
    });

    it('does not send a status that does not exist', async () => {
      await openPayments("?status=failed'--");
      expect(sent(answer())).toBe('page=0&size=25');
    });

    it('does not ask for a range that goes backwards', async () => {
      await openPayments('?from=2026-11-10&to=2026-11-09');
      page.none('payments');
      expect(page.text).toContain('The first day is after the last one.');
    });

    it('goes page by page', async () => {
      await openPayments();
      answer([aPayment()], [], 0, 60);
      page.click('Next');
      expect(sent(answer([aPayment({ id: 30 })], [], 1, 60))).toBe('page=1&size=25');
      expect(page.text).toContain('26–50 of 60');
    });

    it('can try again', async () => {
      await openPayments();
      await page.refuse('GET', 'payments', 'Try later.', 500);
      expect(page.root.querySelector('[role=alert]')!.textContent).toContain('Try later.');
      page.click('Try again');
      answer();
      expect(page.root.querySelector('[role=alert]')).toBeNull();
    });

    it('tries again the page it asked for', async () => {
      await openPayments();
      answer([aPayment()], [], 0, 60);
      page.click('Next');
      await page.refuse('GET', 'payments', 'Try later.', 500);
      page.click('Try again');
      expect(sent(answer([aPayment()], [], 1, 60))).toBe('page=1&size=25');
      page.choose('#payment-status', 'Failed');
      await page.refuse('GET', 'payments', 'Try later.', 500);
      page.click('Try again');
      expect(sent(answer())).toBe('status=failed&page=0&size=25');
    });
  });
});
