import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { PlatformCompanyRow } from '../../../core/models/platform.models';
import { aCompany } from '../testing/fixtures';
import { addDays, companyToday } from '../shared/format';
import { PlatformCompaniesComponent } from './companies';

const ROWS: PlatformCompanyRow[] = [
  aCompany({ id: 1, name: 'Delta Roofing', subscriptionStatus: 'TRIALING', suspendedAt: '2026-12-01T12:00:00', workersTotal: 5, estimatedMonthly: 49 }),
  aCompany({ id: 2, name: 'acme Cleaning', plan: 'Entrepreneur', workersTotal: 13, workerLimit: 10, estimatedMonthly: 13.33 }),
  aCompany({
    id: 3, name: 'Casa Verde', plan: null, subscriptionStatus: null, freeAccessUntil: addDays(companyToday('America/New_York'), 3),
    workersTotal: 100, workerLimit: null, estimatedMonthly: null
  }),
];

describe('PlatformCompaniesComponent', () => {
  let fixture: ComponentFixture<PlatformCompaniesComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;

  const root = (): HTMLElement => fixture.nativeElement;
  const request = (): TestRequest => http.expectOne(req => req.url === `${environment.apiUrl}/platform/companies`);
  const names = () => Array.from(root().querySelectorAll('tbody a')).map(link => link.textContent!.trim());
  const header = (label: string) => Array.from(root().querySelectorAll('th')).find(cell => cell.textContent!.includes(label))!;
  const button = (label: string) => Array.from(root().querySelectorAll('button')).find(found => found.textContent!.includes(label))!;

  async function settle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  function create(params: Record<string, string> = {}): void {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(params) } } },
      ]
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    fixture = TestBed.createComponent(PlatformCompaniesComponent);
    fixture.detectChanges();
  }

  function open(params: Record<string, string> = {}, rows = ROWS): void {
    create(params);
    request().flush(rows);
    fixture.detectChanges();
  }

  function search(text: string): void {
    const box = root().querySelector<HTMLInputElement>('#company-search')!;
    box.value = text;
    box.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function filter(value: string): void {
    const list = root().querySelector<HTMLSelectElement>('#company-status')!;
    list.value = value;
    list.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  function sort(label: string): void {
    header(label).querySelector('button')!.click();
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  it('lists every company by name', () => {
    open();
    expect(names()).toEqual(['acme Cleaning', 'Casa Verde', 'Delta Roofing']);
    expect(root().querySelector('tbody a')!.getAttribute('href')).toBe('/platform/companies/2');
    expect(root().querySelector('p[role=status]')!.textContent!.trim()).toBe('3 companies');
    expect(root().textContent).toContain('13 of 10');
    expect(root().querySelector('tbody')!.textContent).toContain('Over the plan');
  });

  it('searches by name, plan, time zone and number, every word of it', () => {
    open();
    const cases: [string, string[]][] = [
      ['ACME', ['acme Cleaning']], ['growth', ['Delta Roofing']], ['#3', ['Casa Verde']], ['cleaning acme', ['acme Cleaning']],
      ['new_york verde', ['Casa Verde']], ['acme roofing', []],
    ];
    for (const [text, expected] of cases) {
      search(text);
      expect(names()).withContext(text).toEqual(expected);
    }
    expect(root().textContent).toContain('No company matches.');
    button('Clear search').click();
    fixture.detectChanges();
    expect(names().length).toBe(3);
    expect(root().querySelector<HTMLInputElement>('#company-search')!.value).toBe('');
  });

  it('filters by status', () => {
    open();
    const cases: [string, string[]][] = [
      ['ACTIVE', ['acme Cleaning']], ['TRIALING', ['Delta Roofing']], ['PAST_DUE', []], ['INACTIVE', ['Casa Verde']],
      ['SUSPENDED', ['Delta Roofing']], ['FREE_ACCESS', ['Casa Verde']], ['OVER_PLAN', ['acme Cleaning']],
    ];
    for (const [value, expected] of cases) {
      filter(value);
      expect(names()).withContext(value).toEqual(expected);
      expect(navigate.calls.mostRecent().args[1].queryParams.status).toBe(value);
    }
    filter('ALL');
    expect(navigate.calls.mostRecent().args[1].queryParams.status).toBeNull();
    expect(names().length).toBe(3);
  });

  it('opens with the filter and the order of the address', () => {
    open({ status: 'SUSPENDED', sort: 'workersTotal', dir: 'desc' });
    expect(names()).toEqual(['Delta Roofing']);
    expect(root().querySelector<HTMLSelectElement>('#company-status')!.value).toBe('SUSPENDED');
    expect(header('Workers').getAttribute('aria-sort')).toBe('descending');
  });

  it('ignores an address that makes no sense', () => {
    open({ status: 'HACKED', sort: '__proto__', dir: 'up' });
    expect(names().length).toBe(3);
    expect(header('Company').getAttribute('aria-sort')).toBe('ascending');
  });

  it('sorts by a column, the other way the second time', () => {
    open();
    sort('Workers');
    expect(names()).toEqual(['Casa Verde', 'acme Cleaning', 'Delta Roofing']);
    expect(header('Workers').getAttribute('aria-sort')).toBe('descending');
    expect(header('Company').getAttribute('aria-sort')).toBe('none');
    sort('Workers');
    expect(names()).toEqual(['Delta Roofing', 'acme Cleaning', 'Casa Verde']);
    expect(navigate.calls.mostRecent().args[1].queryParams).toEqual({ status: null, sort: 'workersTotal', dir: 'asc' });
  });

  it('leaves the companies without the figure for the end, whatever the direction', () => {
    open();
    sort('Monthly');
    expect(names()).toEqual(['Delta Roofing', 'acme Cleaning', 'Casa Verde']);
    sort('Monthly');
    expect(names()).toEqual(['acme Cleaning', 'Delta Roofing', 'Casa Verde']);
  });

  it('never puts what was searched in the address', () => {
    open();
    search('acme');
    filter('ACTIVE');
    expect(JSON.stringify(navigate.calls.allArgs().map(args => args[1].queryParams))).not.toContain('acme');
  });

  it('exports what is shown, with names that cannot become formulas', async () => {
    let saved: Blob | undefined;
    spyOn(window.URL, 'createObjectURL').and.callFake(blob => { saved = blob as Blob; return 'blob:x'; });
    spyOn(HTMLAnchorElement.prototype, 'click');
    open({}, [...ROWS, aCompany({ id: 4, name: '=cmd()' })]);
    filter('ACTIVE');
    button('Export CSV').click();
    const lines = (await saved!.text()).trim().split('\r\n');
    expect(lines.length).toBe(3);
    expect(lines[0]).toContain('Id,Company,Plan');
    expect(lines[1]).toContain(`4,'=cmd()`);
    expect(lines[2]).toContain('2,acme Cleaning,Entrepreneur,ACTIVE');
  });

  it('says when there are none, or they could not be read', async () => {
    create();
    expect(root().textContent).toContain('Loading...');
    request().flush({ message: 'Try later.' }, { status: 503, statusText: 'x' });
    await settle();
    expect(root().querySelector('[role=alert]')!.textContent).toContain('Try later.');
    expect(root().querySelector('table')).toBeNull();
    button('Try again').click();
    request().flush([]);
    fixture.detectChanges();
    expect(root().textContent).toContain('No company has registered yet.');
    expect(button('Export CSV').disabled).toBeTrue();
  });
});
