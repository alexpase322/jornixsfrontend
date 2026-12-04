import { aCompany } from '../testing/fixtures';
import { addDays, companyToday, formatUtcDate, hasFreeAccess, isOverPlan, money, safeUrl, timeAgo, workersOfLimit } from './format';

describe('platform formats', () => {
  it('say how long ago it was', () => {
    const now = Date.parse('2026-12-03T12:00:00Z');
    expect(timeAgo('2026-12-03T11:59:40', now)).toBe('just now');
    expect(timeAgo('2026-12-03T11:30:00', now)).toBe('30 min ago');
    expect(timeAgo('2026-12-03T11:00:00', now)).toBe('1 hour ago');
    expect(timeAgo('2026-12-03T09:00:00', now)).toBe('3 hours ago');
    expect(timeAgo('2026-12-02T12:00:00', now)).toBe('1 day ago');
    expect(timeAgo('2026-11-03T12:00:00', now)).toBe('30 days ago');
    expect(timeAgo('2026-08-01T12:00:00', now)).toBe('08/01/2026');
    expect(timeAgo('2027-01-05T12:00:00', now)).toBe('01/05/2027');
    expect(timeAgo(null, now)).toBe('--');
    expect(timeAgo('nothing', now)).toBe('--');
  });

  it('write dates and money', () => {
    expect(formatUtcDate('2026-12-03T12:00:00')).toBe('12/03/2026');
    expect(formatUtcDate(null)).toBe('--');
    expect(money(1234.5)).toBe('$1,234.50');
    expect(money(0)).toBe('$0.00');
    expect(money(49, 'eur')).toContain('49.00');
    expect(money(49, 'eur')).not.toContain('$');
    expect(money(49, 'not a currency')).toBe('49.00 NOT A CURRENCY');
    expect(money(412.4, 'USD', 0)).toBe('$412');
    expect(money(null)).toBe('--');
  });

  it('take the day on the calendar of the company', () => {
    const now = new Date('2026-12-03T03:00:00Z');
    expect(companyToday('America/New_York', now)).toBe('2026-12-02');
    expect(companyToday(null, now)).toBe('2026-12-03');
    expect(companyToday('Not/AZone', now)).toBe('2026-12-03');
    expect(addDays('2026-12-03', 60)).toBe('2027-02-01');
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
  });

  it('know who has free access, and who is over the plan', () => {
    const today = companyToday('America/New_York');
    expect(hasFreeAccess(aCompany({ freeAccessUntil: today }))).toBeTrue();
    expect(hasFreeAccess(aCompany({ freeAccessUntil: addDays(today, -1) }))).toBeFalse();
    expect(hasFreeAccess(aCompany())).toBeFalse();
    expect(isOverPlan(aCompany({ workersTotal: 50, workerLimit: 50 }))).toBeFalse();
    expect(isOverPlan(aCompany({ workersTotal: 51, workerLimit: 50 }))).toBeTrue();
    expect(isOverPlan(aCompany({ workersTotal: 900, workerLimit: null }))).toBeFalse();
    expect(workersOfLimit(aCompany({ workersTotal: 7, workerLimit: 10 }))).toBe('7 of 10');
    expect(workersOfLimit(aCompany({ workersTotal: 7, workerLimit: null }))).toBe('7');
  });

  it('only let secure web addresses be followed', () => {
    expect(safeUrl('https://dashboard.stripe.com/x')).toBe('https://dashboard.stripe.com/x');
    for (const url of ['http://dashboard.stripe.com', 'javascript:alert(1)', ' https://x', 'data:text/html,x', '//x', '/platform', '', null, undefined]) {
      expect(safeUrl(url)).withContext(String(url)).toBeNull();
    }
  });
});
