import {
  AuditRow, PaymentRow, PlatformCompany, PlatformCompanyDetail, PlatformHealth, PlatformInvitation, PlatformOverview, PlatformSubscription,
  PlatformUser, StripeEventRow, UnlinkedSubscription
} from '../../../core/models/platform.models';

/** Data of the tests of the platform panel. */

export function aCompany(changes: Partial<PlatformCompany> = {}): PlatformCompany {
  return {
    id: 7, name: 'Acme LLC', plan: 'Growth', planPriceId: 'price_growth', subscriptionStatus: 'ACTIVE', suspendedAt: null,
    freeAccessUntil: null, createdAt: '2026-05-10T10:00:00', timeZone: 'America/New_York', workersTotal: 12, workersActive: 10,
    workersInvited: 2, workerLimit: 50, administrators: 1, workplaces: 1, lastPunchAt: null, weekPunches: 0, weekWorkers: 0,
    lastPayDate: null, payrollRuns: 0, openAlerts: 0, pendingTimesheets: 0, estimatedMonthly: 49,
    address: '1 Main St', phoneNumber: null, einLast4: '6789', suspendedReason: null, stripeCustomerId: 'cus_1',
    stripeSubscriptionId: 'sub_1', logoUrl: null, ...changes
  };
}

export function aDetail(company: Partial<PlatformCompany> = {}, changes: Partial<PlatformCompanyDetail> = {}): PlatformCompanyDetail {
  return {
    company: aCompany(company),
    administrators: [{ id: 1, fullName: 'Ana Ruiz', email: 'ana@acme.test', active: true, createdAt: null, lastLoginAt: null }],
    workplaces: [], payrollRuns: [], alerts: { open: 0, staleShifts: [] }, hoursThisWeek: 0, notes: [], payments: [], audit: [],
    ...changes
  };
}

export function aSubscription(changes: Partial<PlatformSubscription> = {}): PlatformSubscription {
  return {
    linked: true, available: true, error: null, status: 'active', planName: 'Growth', priceId: 'price_growth', interval: 'month',
    amount: 49, currency: 'usd', currentPeriodEnd: '2026-12-20T12:00:00', trialEnd: null, cancelAtPeriodEnd: false,
    dashboardUrl: 'https://dashboard.stripe.com/subscriptions/sub_1', invoices: [], ...changes
  };
}

export function aUser(changes: Partial<PlatformUser> = {}): PlatformUser {
  return {
    id: 3, fullName: 'Pedro Gomez', email: 'pedro@acme.test', role: 'WORKER', status: 'ACTIVE', workerType: 'EMPLOYEE_W2',
    createdAt: '2026-05-17T12:00:00', lastLoginAt: null, companyId: 7, companyName: 'Acme LLC', ...changes
  };
}

export function anOverview(changes: Partial<PlatformOverview> = {}): PlatformOverview {
  return {
    companies: { total: 4, active: 2, trialing: 1, pastDue: 0, canceled: 1, inactive: 0, suspended: 0, freeAccess: 1 },
    people: { workers: 30, activeWorkers: 25, invitedWorkers: 5, administrators: 4 },
    week: { punches: 1200, workersPunching: 20, companiesPunching: 1 },
    money: { estimatedMrr: 147.5, unknownPlan: 0, paidThisMonth: 98, paidLastMonth: 49, failedThisMonth: 0 },
    signups: [{ month: '2026-11', count: 3 }, { month: '2026-12', count: 1 }],
    revenue: [{ month: '2026-11', amount: 49 }, { month: '2026-12', amount: 98 }],
    attention: [], recent: [], ...changes
  };
}

export function aPayment(changes: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: 1, date: '2026-12-01T12:00:00', amount: 49, currency: 'USD', status: 'succeeded', customerEmail: 'ana@acme.test',
    invoiceId: 'in_1', companyId: 7, companyName: 'Acme LLC', ...changes
  };
}

export function anInvitation(changes: Partial<PlatformInvitation> = {}): PlatformInvitation {
  return {
    id: 9, email: 'new@shop.test', planName: 'Growth', priceId: 'price_growth', createdAt: '2026-12-01T12:00:00', expiresAt: '2026-12-08T12:00:00',
    expired: false, paid: false, freeAccessUntil: '2027-01-31', emailInUse: false, ...changes
  };
}

export function anUnlinked(changes: Partial<UnlinkedSubscription> = {}): UnlinkedSubscription {
  return {
    customerId: 'cus_9', email: 'paid@shop.test', subscriptionId: 'sub_9', status: 'active', planName: 'Growth', priceId: 'price_growth',
    createdAt: '2026-11-20T12:00:00', ...changes
  };
}

export function anEvent(changes: Partial<StripeEventRow> = {}): StripeEventRow {
  return {
    id: 11, eventId: 'evt_11', type: 'invoice.payment_succeeded', status: 'PROCESSED', error: null, attempts: 1, customerId: 'cus_1',
    email: 'ana@acme.test', companyId: 7, companyName: 'Acme LLC', receivedAt: '2026-12-01T12:00:05', createdAt: '2026-12-01T12:00:00', ...changes
  };
}

export function anAction(changes: Partial<AuditRow> = {}): AuditRow {
  return {
    id: 1, at: '2026-12-01T12:00:00', actor: 'owner@example.test', action: 'COMPANY_SUSPENDED', companyId: 7, companyName: 'Acme LLC',
    target: 'Acme LLC', reason: 'Did not pay', details: null, ...changes
  };
}

export function aHealth(changes: Partial<PlatformHealth> = {}): PlatformHealth {
  return {
    database: { ok: true, ms: 4 }, stripe: { ok: true, error: null }, mail: { configured: true }, serverTime: '2026-12-03T12:00:00',
    jvmTimeZone: 'America/New_York', startedAt: '2026-12-01T08:00:00', memoryUsedMb: 210, memoryMaxMb: 512, lastStripeEventAt: null,
    lastPunchAt: null, ...changes
  };
}
