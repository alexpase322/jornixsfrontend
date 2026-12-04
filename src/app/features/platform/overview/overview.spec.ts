import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { AttentionItem, PlatformOverview } from '../../../core/models/platform.models';
import { anOverview } from '../testing/fixtures';
import { PlatformOverviewComponent } from './overview';

function item(changes: Partial<AttentionItem>): AttentionItem {
  return { code: 'X', severity: 'warning', title: 'Check this', detail: '', companyId: null, link: null, ...changes };
}

describe('PlatformOverviewComponent', () => {
  let fixture: ComponentFixture<PlatformOverviewComponent>;
  let http: HttpTestingController;

  const root = (): HTMLElement => fixture.nativeElement;
  const request = (): TestRequest => http.expectOne(req => req.url === `${environment.apiUrl}/platform/overview`);
  const attention = () => Array.from(root().querySelectorAll('#attention-list > li'));
  const button = (label: string) => Array.from(root().querySelectorAll('button')).find(found => found.textContent!.includes(label));

  async function settle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  function open(overview: Partial<PlatformOverview> = {}): void {
    fixture.detectChanges();
    request().flush(anOverview(overview));
    fixture.detectChanges();
  }

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PlatformOverviewComponent);
  });

  afterEach(() => http.verify());

  it('shows the figures', () => {
    fixture.detectChanges();
    expect(root().querySelector('[role=status]')).not.toBeNull();
    request().flush(anOverview({ recent: [{ at: '2026-12-01T12:00:00', kind: 'PAYMENT', title: 'Payment received', companyId: 7, companyName: 'Acme LLC' }] }));
    fixture.detectChanges();
    const tiles = Array.from(root().querySelectorAll('.ui-stat-value')).map(tile => tile.textContent!.trim());
    expect(tiles).toEqual(['4', '$147.50', '$98.00', '20']);
    expect(root().textContent).toContain('1,200 punches in 1 company');
    expect(root().textContent).toContain('$49.00 last month');
    expect(root().textContent).toContain('4 in 12 months');
    expect(root().textContent).toContain('$147 in 12 months');
    expect(root().textContent).toContain('Nothing needs your attention.');
    expect(root().querySelector('a[href="/platform/companies/7"]')!.textContent).toBe('Acme LLC');
  });

  it('says what the estimate leaves out, and what failed', () => {
    open({ money: { estimatedMrr: 0, unknownPlan: 1, paidThisMonth: 0, paidLastMonth: 0, failedThisMonth: 2 } });
    expect(root().textContent).toContain('Without 1 company whose plan is unknown');
    expect(root().textContent).toContain('2 failed this month');
  });

  it('takes to the companies of each status', () => {
    open();
    const links = Array.from(root().querySelectorAll('section[aria-labelledby=by-status] a')).map(link => link.getAttribute('href'));
    expect(links).toContain('/platform/companies?status=TRIALING');
    expect(links).toContain('/platform/companies?status=FREE_ACCESS');
    expect(links.length).toBe(7);
  });

  it('puts the most serious first, and the rest behind a button', () => {
    const notes = Array.from({ length: 9 }, (_, i) => item({ severity: 'info', title: `Note ${i}` }));
    open({ attention: [...notes, item({ severity: 'danger', title: 'Stripe failed' })] });
    expect(attention().length).toBe(8);
    expect(attention()[0].textContent).toContain('Stripe failed');
    expect(attention()[0].textContent).toContain('Urgent');
    button('Show all 10')!.click();
    fixture.detectChanges();
    expect(attention().length).toBe(10);
    expect(button('Show less')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('takes to where each thing is solved', () => {
    open({
      attention: [
        item({ link: '/platform/billing?tab=events' }),
        item({ link: 'https://dashboard.stripe.com/x', companyId: 7 }),
        item({ companyId: 9 }),
        item({ link: '/admin/dashboard', companyId: 9 }),
      ]
    });
    const links = attention().map(row => row.querySelector('a')!);
    expect(links.map(link => link.getAttribute('href')))
      .toEqual(['/platform/billing?tab=events', 'https://dashboard.stripe.com/x', '/platform/companies/9', '/platform/companies/9']);
    expect(links[1].rel).toBe('noopener noreferrer');
  });

  for (const link of ['javascript:alert(1)', 'http://evil.test', '//evil.test', '/platformx', '/admin/dashboard', 'data:text/html,x']) {
    it(`does not follow ${link}`, () => {
      open({ attention: [item({ link })] });
      expect(attention()[0].querySelector('a')).toBeNull();
    });
  }

  it('can try again, and keeps what it shows while it is read again', async () => {
    fixture.detectChanges();
    request().flush({ message: 'Try later.' }, { status: 500, statusText: 'x' });
    await settle();
    expect(root().querySelector('[role=alert]')!.textContent).toContain('Try later.');
    button('Try again')!.click();
    fixture.detectChanges();
    expect(root().querySelector('[role=alert]')).toBeNull();
    request().flush(anOverview());
    fixture.detectChanges();
    button('Refresh')!.click();
    fixture.detectChanges();
    expect(root().querySelector('.ui-stat-value')).not.toBeNull();
    request().error(new ProgressEvent('error'));
    await settle();
    expect(root().querySelector('[role=alert]')).not.toBeNull();
    expect(root().querySelector('.ui-stat-value')).not.toBeNull();
  });
});
