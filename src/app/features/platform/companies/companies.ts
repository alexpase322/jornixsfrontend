import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PlatformService } from '../../../core/services/platform';
import { PlatformCompanyRow } from '../../../core/models/platform.models';
import { toIso } from '../../../shared/directives/date-picker';
import { apiErrorMessage } from '../../../shared/utils/download';
import { CsvColumn, downloadCsv } from '../../../shared/utils/csv';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';
import { CompanyBadgesComponent } from '../shared/company-badges';
import { formatUtcDate, hasFreeAccess, isOverPlan, money, timeAgo, workersOfLimit } from '../shared/format';

type SortKey = 'name' | 'plan' | 'workersTotal' | 'weekPunches' | 'lastPunchAt' | 'lastPayDate' | 'toReview' | 'estimatedMonthly' | 'createdAt';
type Direction = 'asc' | 'desc';

interface Column {
  key: SortKey;
  label: string;
  /** How it is sorted the first time. */
  first: Direction;
  numeric: boolean;
  value: (company: PlatformCompanyRow) => string | number | null;
}

const COLUMNS: Column[] = [
  { key: 'name', label: 'Company', first: 'asc', numeric: false, value: company => company.name.toLowerCase() },
  { key: 'plan', label: 'Plan', first: 'asc', numeric: false, value: company => company.plan?.toLowerCase() ?? null },
  { key: 'workersTotal', label: 'Workers', first: 'desc', numeric: true, value: company => company.workersTotal },
  { key: 'weekPunches', label: 'This week', first: 'desc', numeric: true, value: company => company.weekPunches },
  { key: 'lastPunchAt', label: 'Last punch', first: 'desc', numeric: false, value: company => company.lastPunchAt },
  { key: 'lastPayDate', label: 'Last payroll', first: 'desc', numeric: false, value: company => company.lastPayDate },
  { key: 'toReview', label: 'To review', first: 'desc', numeric: true, value: company => company.openAlerts + company.pendingTimesheets },
  { key: 'estimatedMonthly', label: 'Monthly', first: 'desc', numeric: true, value: company => company.estimatedMonthly },
  { key: 'createdAt', label: 'Since', first: 'desc', numeric: false, value: company => company.createdAt },
];

interface Filter {
  value: string;
  label: string;
  matches: (company: PlatformCompanyRow) => boolean;
}

/** A company without a status counts as inactive: it cannot sign in either. */
function subscription(status: string, label: string): Filter {
  return { value: status, label, matches: company => (company.subscriptionStatus ?? 'INACTIVE') === status };
}

const FILTERS: Filter[] = [
  { value: 'ALL', label: 'All', matches: () => true },
  subscription('ACTIVE', 'Active'),
  subscription('TRIALING', 'Trialing'),
  subscription('PAST_DUE', 'Past due'),
  subscription('CANCELED', 'Canceled'),
  subscription('INACTIVE', 'Inactive or none'),
  { value: 'SUSPENDED', label: 'Suspended', matches: company => !!company.suspendedAt },
  { value: 'FREE_ACCESS', label: 'Free access', matches: hasFreeAccess },
  { value: 'OVER_PLAN', label: 'Over the plan', matches: isOverPlan },
];

const CSV: CsvColumn<PlatformCompanyRow>[] = [
  { header: 'Id', value: company => company.id },
  { header: 'Company', value: company => company.name },
  { header: 'Plan', value: company => company.plan },
  { header: 'Subscription', value: company => company.subscriptionStatus },
  { header: 'Suspended at (UTC)', value: company => company.suspendedAt },
  { header: 'Free access until', value: company => company.freeAccessUntil },
  { header: 'Created at (UTC)', value: company => company.createdAt },
  { header: 'Time zone', value: company => company.timeZone },
  { header: 'Workers', value: company => company.workersTotal },
  { header: 'Active workers', value: company => company.workersActive },
  { header: 'Invited workers', value: company => company.workersInvited },
  { header: 'Worker limit', value: company => company.workerLimit },
  { header: 'Administrators', value: company => company.administrators },
  { header: 'Workplaces', value: company => company.workplaces },
  { header: 'Last punch (UTC)', value: company => company.lastPunchAt },
  { header: 'Punches this week', value: company => company.weekPunches },
  { header: 'Workers punching this week', value: company => company.weekWorkers },
  { header: 'Last pay date', value: company => company.lastPayDate },
  { header: 'Payroll runs', value: company => company.payrollRuns },
  { header: 'Open alerts', value: company => company.openAlerts },
  { header: 'Pending timesheets', value: company => company.pendingTimesheets },
  { header: 'Estimated monthly (USD)', value: company => company.estimatedMonthly },
];

/** All companies, to search, sort and export. */
@Component({
  selector: 'app-platform-companies',
  standalone: true,
  imports: [CommonModule, RouterLink, CompanyBadgesComponent],
  templateUrl: './companies.html',
})
export class PlatformCompaniesComponent implements OnInit {
  private platform = inject(PlatformService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  companies = signal<PlatformCompanyRow[] | null>(null);
  isLoading = signal(true);
  loadError = signal<string | null>(null);

  search = signal('');
  status = signal('ALL');
  sort = signal<SortKey>('name');
  direction = signal<Direction>('asc');

  readonly columns = COLUMNS;
  readonly filters = FILTERS;

  visible = computed(() => {
    const words = this.search().trim().toLowerCase().split(/\s+/).filter(Boolean);
    const filter = FILTERS.find(item => item.value === this.status()) ?? FILTERS[0];
    const { value } = COLUMNS.find(item => item.key === this.sort())!;
    const sign = this.direction() === 'asc' ? 1 : -1;
    return (this.companies() ?? [])
      .filter(company => filter.matches(company) && words.every(word => searchText(company).includes(word)))
      .sort((a, b) => compare(value(a), value(b), sign) || a.name.localeCompare(b.name) || a.id - b.id);
  });

  readonly money = money;
  readonly timeAgo = timeAgo;
  readonly formatDate = formatUtcDate;
  readonly formatDateTime = formatUtcDateTime;
  readonly isOverPlan = isOverPlan;
  readonly workersOfLimit = workersOfLimit;

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const status = params.get('status');
    const column = COLUMNS.find(item => item.key === params.get('sort'));
    if (FILTERS.some(item => item.value === status)) {
      this.status.set(status!);
    }
    if (column) {
      this.sort.set(column.key);
      this.direction.set(params.get('dir') === 'desc' ? 'desc' : 'asc');
    }
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.platform.getCompanies().subscribe({
      next: companies => {
        this.companies.set(companies);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the companies.'));
      }
    });
  }

  setStatus(status: string): void {
    this.status.set(status);
    this.keepInAddress();
  }

  sortBy(column: Column): void {
    if (this.sort() === column.key) {
      this.direction.update(direction => direction === 'asc' ? 'desc' : 'asc');
    } else {
      this.sort.set(column.key);
      this.direction.set(column.first);
    }
    this.keepInAddress();
  }

  ariaSort(column: Column): 'ascending' | 'descending' | 'none' {
    if (this.sort() !== column.key) {
      return 'none';
    }
    return this.direction() === 'asc' ? 'ascending' : 'descending';
  }

  clear(): void {
    this.search.set('');
    this.setStatus('ALL');
  }

  exportCsv(): void {
    downloadCsv(`jornixs-companies-${toIso(new Date())}.csv`, this.visible(), CSV);
  }

  /** So the list is the same when coming back from a company. What was searched is not kept. */
  private keepInAddress(): void {
    const byDefault = this.sort() === 'name' && this.direction() === 'asc';
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        status: this.status() === 'ALL' ? null : this.status(),
        sort: byDefault ? null : this.sort(),
        dir: byDefault ? null : this.direction(),
      },
      replaceUrl: true,
    });
  }
}

function searchText(company: PlatformCompanyRow): string {
  return `${company.name} ${company.plan ?? ''} ${company.timeZone ?? ''} #${company.id}`.toLowerCase();
}

/** Companies without the figure go last, whatever the direction. */
function compare(a: string | number | null, b: string | number | null, sign: number): number {
  if (a === null || b === null) {
    return Number(a === null) - Number(b === null);
  }
  return (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b))) * sign;
}
