import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuditRow } from '../../../core/models/platform.models';
import { aCompany, anAction } from '../testing/fixtures';
import { TestPage } from '../testing/page';
import { PlatformAuditComponent } from './audit';

describe('PlatformAuditComponent', () => {
  let http: HttpTestingController;
  let router: Router;
  let page: TestPage;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([{ path: 'platform/audit', component: PlatformAuditComponent }, { path: '**', children: [] }])]
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => http.verify());

  async function open(query = ''): Promise<void> {
    harness = await RouterTestingHarness.create(`/platform/audit${query}`);
    page = new TestPage(harness.fixture, http);
    page.answer('GET', 'companies', [aCompany(), aCompany({ id: 8, name: 'Aaa Inc' })]);
  }

  function answer(items: AuditRow[] = [anAction()], at = 0, total = items.length): TestRequest {
    return page.answer('GET', 'audit', { items, page: at, size: 50, total });
  }

  const sent = (request: TestRequest) => request.request.params.toString();

  it('shows what was done from the panel, with its company', async () => {
    await open();
    expect(sent(answer([anAction(), anAction({ id: 2, action: 'TOTP_SET_UP', companyId: null, companyName: null, reason: null, target: null })])))
      .toBe('source=PLATFORM&page=0&size=50');
    expect(page.text).toContain('Company suspended');
    expect(page.text).toContain('Authenticator app set up');
    expect(page.root.querySelector('tbody a')!.getAttribute('href')).toBe('/platform/companies/7');
  });

  it('what people wrote is plain text', async () => {
    await open();
    answer([anAction({ reason: '<img src=x onerror=alert(1)>', details: '<script>1</script>', target: '<a href="javascript:1">x</a>' })]);
    expect(page.text).toContain('<img src=x onerror=alert(1)>');
    expect(page.root.querySelector('img, script, a[href^=javascript]')).toBeNull();
  });

  it('filters, and keeps the filters in the address', async () => {
    await open();
    answer();
    page.click('In the companies');
    answer();
    expect(page.all<HTMLOptionElement>('#filter-company option').map(option => option.text)).toEqual(['All', 'Aaa Inc', 'Acme LLC']);
    page.choose('#filter-company', 'Acme LLC');
    answer();
    page.pickDate('#audit-from', '2026-11-01');
    answer();
    page.pickDate('#audit-to', '2026-11-30');
    const last = answer([]);
    expect(sent(last)).toBe('source=COMPANY&companyId=7&from=2026-11-01&to=2026-11-30&page=0&size=50');
    expect(page.text).toContain('Nothing matches these filters.');
    await harness.fixture.whenStable();
    expect(router.url).toBe('/platform/audit?source=COMPANY&companyId=7&from=2026-11-01&to=2026-11-30');

    page.click('Clear filters');
    expect(sent(answer())).toBe('source=COMPANY&page=0&size=50');
    await harness.fixture.whenStable();
    expect(router.url).toBe('/platform/audit?source=COMPANY');
    expect(page.labels()).not.toContain('Clear filters');
  });

  it('starts with the filters of the address', async () => {
    await open('?source=COMPANY&companyId=7&from=2026-11-01');
    expect(sent(answer())).toBe('source=COMPANY&companyId=7&from=2026-11-01&page=0&size=50');
    const list = page.root.querySelector<HTMLSelectElement>('#filter-company')!;
    expect(list.selectedOptions[0].text).toBe('Acme LLC');
    expect(page.root.querySelector<HTMLInputElement>('#audit-from')!.value).toBe('11/01/2026');
    expect(page.root.querySelector('label:has(input:checked)')!.textContent).toBe('In the companies');
  });

  it('names a company that is not in the list', async () => {
    await open('?companyId=99');
    answer([]);
    expect(page.root.querySelector<HTMLSelectElement>('#filter-company')!.selectedOptions[0].text).toBe('Company #99');
  });

  it('what is not valid in the address is no filter', async () => {
    await open('?source=EVERYTHING&companyId=7%20or%201&from=2026-02-30&to=x');
    expect(sent(answer())).toBe('source=PLATFORM&page=0&size=50');
  });

  it('does not ask for a range that goes backwards', async () => {
    await open('?from=2026-11-10');
    answer();
    page.pickDate('#audit-to', '2026-11-09');
    page.none('audit');
    expect(page.text).toContain('The first day is after the last one.');
    page.pickDate('#audit-to', '2026-11-10');
    answer();
    expect(page.text).not.toContain('The first day is after the last one.');
  });

  it('goes page by page, and from the first one when the filters change', async () => {
    await open();
    answer([anAction()], 0, 120);
    page.click('Next');
    expect(sent(answer([anAction({ id: 60 })], 1, 120))).toContain('page=1');
    expect(page.text).toContain('51–100 of 120');
    page.click('In the companies');
    expect(sent(answer())).toContain('page=0');
  });

  it('does not show an earlier answer that arrives late', async () => {
    await open();
    const first = page.call('GET', 'audit');
    page.click('In the companies');
    expect(first.cancelled).toBeTrue();
    answer([anAction({ action: 'PAYROLL_FINALIZED' })]);
    expect(page.text).toContain('Payroll finalized');
  });

  it('can try again', async () => {
    await open();
    await page.refuse('GET', 'audit', 'Try later.', 500);
    expect(page.root.querySelector('[role=alert]')!.textContent).toContain('Try later.');
    page.click('Try again');
    answer();
    expect(page.root.querySelector('[role=alert]')).toBeNull();
  });

  it('tries again, or refreshes, the page it asked for', async () => {
    await open();
    answer([anAction()], 0, 120);
    page.click('Next');
    await page.refuse('GET', 'audit', 'Try later.', 500);
    page.click('Try again');
    expect(sent(answer([anAction()], 1, 120))).toContain('page=1');
    page.click('In the companies');
    await page.refuse('GET', 'audit', 'Try later.', 500);
    page.click('Try again');
    expect(sent(page.call('GET', 'audit'))).toBe('source=COMPANY&page=0&size=50');
    page.click('From this panel');
    await page.refuse('GET', 'audit', 'Try later.', 500);
    page.click('Refresh');
    expect(sent(answer())).toBe('source=PLATFORM&page=0&size=50');
  });

  it('works without the list of companies', async () => {
    harness = await RouterTestingHarness.create('/platform/audit');
    page = new TestPage(harness.fixture, http);
    await page.refuse('GET', 'companies', 'x', 500);
    answer();
    expect(page.text).toContain('The companies could not be loaded.');
    expect(page.text).toContain('Company suspended');
  });

  it('asks for nothing more once it is left', async () => {
    await open();
    const request = page.call('GET', 'audit');
    await harness.navigateByUrl('/elsewhere');
    expect(request.cancelled).toBeTrue();
  });
});
