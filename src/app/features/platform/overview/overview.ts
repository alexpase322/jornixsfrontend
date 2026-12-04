import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, UrlTree } from '@angular/router';
import { PlatformService } from '../../../core/services/platform';
import { AttentionItem, PlatformOverview, Severity } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';
import { MonthBarsComponent } from '../shared/month-bars';
import { StatTileComponent } from '../shared/stat-tile';
import { StatusBadgeComponent, statusLabel } from '../shared/status-badge';
import { money, safeUrl, timeAgo } from '../shared/format';

const SEVERITIES: Severity[] = ['danger', 'warning', 'info'];
const SEVERITY_LABELS: Record<Severity, string> = { danger: 'Urgent', warning: 'Check', info: 'Note' };
const FIRST_ITEMS = 8;

/** Everything that happens on the platform, at a glance. */
@Component({
  selector: 'app-platform-overview',
  standalone: true,
  imports: [CommonModule, RouterLink, MonthBarsComponent, StatTileComponent, StatusBadgeComponent],
  templateUrl: './overview.html',
})
export class PlatformOverviewComponent implements OnInit {
  private platform = inject(PlatformService);
  private router = inject(Router);

  overview = signal<PlatformOverview | null>(null);
  isLoading = signal(true);
  loadError = signal<string | null>(null);
  showAllAttention = signal(false);

  /** Figures of the list of companies, each with its filter. */
  statuses = computed(() => {
    const companies = this.overview()?.companies;
    return companies ? [
      { label: 'Active', filter: 'ACTIVE', count: companies.active },
      { label: 'Trialing', filter: 'TRIALING', count: companies.trialing },
      { label: 'Past due', filter: 'PAST_DUE', count: companies.pastDue },
      { label: 'Canceled', filter: 'CANCELED', count: companies.canceled },
      { label: 'Inactive', filter: 'INACTIVE', count: companies.inactive },
      { label: 'Suspended', filter: 'SUSPENDED', count: companies.suspended },
      { label: 'Free access', filter: 'FREE_ACCESS', count: companies.freeAccess },
    ] : [];
  });

  /** The most serious first. */
  attention = computed(() => [...this.overview()?.attention ?? []]
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)));
  visibleAttention = computed(() => this.showAllAttention() ? this.attention() : this.attention().slice(0, FIRST_ITEMS));

  signups = computed(() => (this.overview()?.signups ?? []).map(item => ({ month: item.month, value: item.count })));
  signupsTotal = computed(() => this.signups().reduce((sum, item) => sum + item.value, 0));
  revenue = computed(() => (this.overview()?.revenue ?? []).map(item => ({ month: item.month, value: item.amount })));
  revenueTotal = computed(() => this.revenue().reduce((sum, item) => sum + item.value, 0));

  readonly severityLabels = SEVERITY_LABELS;
  readonly label = statusLabel;
  readonly money = money;
  readonly timeAgo = timeAgo;
  readonly formatDateTime = formatUtcDateTime;
  readonly formatMoney = (value: number) => money(value, 'USD', 0);

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.platform.getOverview().subscribe({
      next: overview => {
        this.overview.set(overview);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the overview.'));
      }
    });
  }

  companiesHint(): string {
    const companies = this.overview()!.companies;
    return `${companies.active} active, ${companies.trialing} in trial`;
  }

  revenueHint(): string {
    const { unknownPlan } = this.overview()!.money;
    return unknownPlan > 0
      ? `Without ${unknownPlan} ${unknownPlan === 1 ? 'company' : 'companies'} whose plan is unknown`
      : 'Per month, by the price of each plan';
  }

  paidHint(): string {
    const { paidLastMonth, failedThisMonth } = this.overview()!.money;
    const last = `${money(paidLastMonth)} last month`;
    return failedThisMonth > 0 ? `${last}, ${failedThisMonth} failed this month` : last;
  }

  weekHint(): string {
    const week = this.overview()!.week;
    return `${week.punches.toLocaleString('en-US')} punches in ${week.companiesPunching} ${week.companiesPunching === 1 ? 'company' : 'companies'}`;
  }

  /** Where an item is solved, inside the panel. */
  insideLink(item: AttentionItem): UrlTree | null {
    if (item.link && /^\/platform(?=[/?#]|$)/.test(item.link)) {
      return this.router.parseUrl(item.link);
    }
    return item.companyId !== null && !this.outsideLink(item) ? this.router.createUrlTree(['/platform/companies', item.companyId]) : null;
  }

  /** Or in another site (Stripe). */
  outsideLink(item: AttentionItem): string | null {
    return safeUrl(item.link);
  }
}
