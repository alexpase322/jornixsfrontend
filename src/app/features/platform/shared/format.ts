import { PlatformCompanyRow, PlatformPlan } from '../../../core/models/platform.models';
import { formatUtcDateTime, parseUtc } from '../../../shared/utils/utc-time';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function count(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? '' : 's'} ago`;
}

/** How long ago an API timestamp was. Older than 60 days, or still to come, is shown as a date. */
export function timeAgo(value: string | null | undefined, now = Date.now()): string {
  if (!value) {
    return '--';
  }
  const elapsed = now - parseUtc(value).getTime();
  if (Number.isNaN(elapsed)) {
    return '--';
  }
  if (elapsed < -MINUTE || elapsed >= 60 * DAY) {
    return formatUtcDate(value);
  }
  if (elapsed < MINUTE) {
    return 'just now';
  }
  if (elapsed < HOUR) {
    return `${Math.floor(elapsed / MINUTE)} min ago`;
  }
  return elapsed < DAY ? count(Math.floor(elapsed / HOUR), 'hour') : count(Math.floor(elapsed / DAY), 'day');
}

/** API timestamp as a date in the device's time zone. */
export function formatUtcDate(value: string | null | undefined): string {
  return formatUtcDateTime(value).split(',')[0];
}

/** Amount in its currency. Stripe writes the currency in small letters. */
export function money(amount: number | null | undefined, currency: string | null = 'USD', decimals = 2): string {
  if (amount === null || amount === undefined) {
    return '--';
  }
  const code = (currency || 'USD').toUpperCase();
  try {
    return amount.toLocaleString('en-US', { style: 'currency', currency: code, minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  } catch {
    return `${amount.toFixed(decimals)} ${code}`;
  }
}

/** A plan with its price and its limit of workers. */
export function describePlan(plan: PlatformPlan): string {
  const workers = plan.workerLimit === null ? 'no limit of workers' : `up to ${plan.workerLimit} workers`;
  return `${plan.name}, ${money(plan.amount)} per ${plan.interval}, ${workers}`;
}

/** Today (yyyy-MM-dd) on the calendar of the company. Without a time zone its days are UTC. */
export function companyToday(timeZone: string | null, now = new Date()): string {
  const inZone = (zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  try {
    return inZone(timeZone || 'UTC');
  } catch {
    return inZone('UTC');
  }
}

/** A calendar date moved by some days. */
export function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function hasFreeAccess(company: Pick<PlatformCompanyRow, 'freeAccessUntil' | 'timeZone'>): boolean {
  return !!company.freeAccessUntil && company.freeAccessUntil >= companyToday(company.timeZone);
}

/** More workers than the plan allows. */
export function isOverPlan(company: Pick<PlatformCompanyRow, 'workerLimit' | 'workersTotal'>): boolean {
  return company.workerLimit !== null && company.workersTotal > company.workerLimit;
}

/** "7 of 10", or only "7" when the plan has no known limit. */
export function workersOfLimit(company: Pick<PlatformCompanyRow, 'workerLimit' | 'workersTotal'>): string {
  return company.workerLimit === null ? `${company.workersTotal}` : `${company.workersTotal} of ${company.workerLimit}`;
}

/** Addresses that come from the API are only followed when they are secure web addresses. */
export function safeUrl(url: string | null | undefined): string | null {
  return url && /^https:\/\//i.test(url) ? url : null;
}
