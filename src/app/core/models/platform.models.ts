/**
 * Platform panel: the private place above all companies.
 * Dates and times are UTC without offset (see shared/utils/utc-time); calendar dates are yyyy-MM-dd.
 */

export type Severity = 'danger' | 'warning' | 'info';
export type BillingInterval = 'month' | 'year';

export interface Paged<T> {
  items: T[];
  /** From 0. */
  page: number;
  size: number;
  total: number;
}

// --- Sign-in ---

export interface PlatformChallenge {
  challenge: string;
  expiresAt: string;
  /** The second step was never set up: it has to be done now. */
  setupRequired: boolean;
}

export interface TotpSetup {
  secret: string;
  otpauthUri: string;
  qrDataUri: string;
}

export interface PlatformSignIn {
  token: string;
  expiresAt: string;
  email: string;
  /** Shown once, only after the first-time setup. */
  recoveryCodes: string[] | null;
}

export interface PlatformMe {
  email: string;
  expiresAt: string;
  recoveryCodesLeft: number;
}

export interface PlatformSessionRow {
  id: number;
  createdAt: string;
  lastUsedAt: string;
  ip: string | null;
  userAgent: string | null;
  current: boolean;
}

export interface RecoveryCodes {
  recoveryCodes: string[];
}

// --- Overview ---

export interface PlatformOverview {
  companies: {
    total: number;
    active: number;
    trialing: number;
    pastDue: number;
    canceled: number;
    inactive: number;
    suspended: number;
    freeAccess: number;
  };
  people: { workers: number; activeWorkers: number; invitedWorkers: number; administrators: number };
  week: { punches: number; workersPunching: number; companiesPunching: number };
  money: {
    estimatedMrr: number;
    /** Companies that count as paying but whose plan is not in the catalog. */
    unknownPlan: number;
    paidThisMonth: number;
    paidLastMonth: number;
    failedThisMonth: number;
  };
  /** 12 months, "2026-12". */
  signups: { month: string; count: number }[];
  /** 12 months, USD. */
  revenue: { month: string; amount: number }[];
  attention: AttentionItem[];
  recent: RecentItem[];
}

export interface AttentionItem {
  code: string;
  severity: Severity;
  title: string;
  detail: string;
  companyId: number | null;
  link: string | null;
}

export interface RecentItem {
  at: string;
  kind: string;
  title: string;
  companyId: number | null;
  companyName: string | null;
}

// --- Companies ---

export interface PlatformCompanyRow {
  id: number;
  name: string;
  plan: string | null;
  planPriceId: string | null;
  subscriptionStatus: string | null;
  suspendedAt: string | null;
  freeAccessUntil: string | null;
  createdAt: string | null;
  timeZone: string | null;
  workersTotal: number;
  workersActive: number;
  workersInvited: number;
  /** null: no limit known. */
  workerLimit: number | null;
  administrators: number;
  workplaces: number;
  lastPunchAt: string | null;
  weekPunches: number;
  weekWorkers: number;
  lastPayDate: string | null;
  payrollRuns: number;
  openAlerts: number;
  pendingTimesheets: number;
  estimatedMonthly: number | null;
}

export interface PlatformCompany extends PlatformCompanyRow {
  address: string | null;
  phoneNumber: string | null;
  einLast4: string | null;
  suspendedReason: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  logoUrl: string | null;
}

export interface PlatformAdministrator {
  id: number;
  fullName: string;
  email: string;
  active: boolean;
  createdAt: string | null;
  lastLoginAt: string | null;
}

export interface PlatformWorkplace {
  id: number;
  name: string;
  address: string | null;
  workers: number;
}

export interface PlatformPayrollRun {
  id: number;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  employees: number;
  grossPay: number;
  netPay: number;
}

export interface StaleShift {
  workerName: string;
  since: string;
  workplaceName: string | null;
}

export interface CompanyNote {
  id: number;
  at: string;
  adminEmail: string;
  text: string;
}

export interface PlatformCompanyDetail {
  company: PlatformCompany;
  administrators: PlatformAdministrator[];
  workplaces: PlatformWorkplace[];
  payrollRuns: PlatformPayrollRun[];
  alerts: { open: number; staleShifts: StaleShift[] };
  hoursThisWeek: number;
  notes: CompanyNote[];
  payments: PaymentRow[];
  audit: AuditRow[];
}

export interface UpdateCompanyRequest {
  companyName: string;
  address: string;
  phoneNumber: string;
  /** null leaves the EIN as it is. */
  ein: string | null;
  reason: string;
}

/** Answer to "view as company": a read-only token of one administrator. */
export interface ViewAsGrant {
  token: string;
  expiresAt: string;
  companyId: number;
  companyName: string;
  adminName: string;
}

// --- Subscription ---

export interface SubscriptionInvoice {
  id: string;
  number: string | null;
  date: string | null;
  amount: number;
  currency: string;
  status: string | null;
  hostedUrl: string | null;
}

export interface PlatformSubscription {
  /** The company has Stripe ids. */
  linked: boolean;
  /** Stripe answered. */
  available: boolean;
  error: string | null;
  status: string | null;
  planName: string | null;
  priceId: string | null;
  interval: BillingInterval | null;
  amount: number | null;
  currency: string | null;
  currentPeriodEnd: string | null;
  trialEnd: string | null;
  cancelAtPeriodEnd: boolean;
  dashboardUrl: string | null;
  invoices: SubscriptionInvoice[];
}

export interface PlatformPlan {
  priceId: string;
  name: string;
  interval: BillingInterval;
  amount: number;
  workerLimit: number | null;
}

// --- Users ---

export type UserRoleFilter = 'ALL' | 'ADMIN' | 'WORKER';
export type UserStatus = 'ACTIVE' | 'INVITED' | 'DEACTIVATED';
export type UserStatusFilter = 'ALL' | UserStatus;

export interface UserSearch {
  q: string;
  companyId: number | null;
  role: UserRoleFilter;
  status: UserStatusFilter;
  page: number;
  size: number;
}

export interface PlatformUser {
  id: number;
  fullName: string;
  email: string;
  role: 'ADMIN' | 'WORKER';
  status: UserStatus;
  workerType: string | null;
  createdAt: string | null;
  lastLoginAt: string | null;
  companyId: number;
  companyName: string;
}

// --- Invitations ---

export interface PlatformInvitation {
  id: number;
  email: string;
  planName: string | null;
  priceId: string | null;
  createdAt: string | null;
  expiresAt: string | null;
  expired: boolean;
  paid: boolean;
  freeAccessUntil: string | null;
  /** Someone already uses this e-mail, so it cannot register. */
  emailInUse: boolean;
}

export interface CreateInvitationRequest {
  email: string;
  priceId: string;
  freeAccessUntil: string;
  reason: string;
}

/** A live Stripe subscription without a company and without an invitation. */
export interface UnlinkedSubscription {
  customerId: string;
  email: string | null;
  subscriptionId: string;
  status: string;
  planName: string | null;
  priceId: string | null;
  createdAt: string | null;
}

export interface UnlinkedSubscriptions {
  available: boolean;
  error: string | null;
  items: UnlinkedSubscription[];
}

// --- Payments, Stripe events, audit ---

export interface PaymentRow {
  id: number;
  date: string | null;
  amount: number;
  currency: string;
  status: string;
  customerEmail: string | null;
  invoiceId: string | null;
  companyId: number | null;
  companyName: string | null;
}

export interface PaymentTotal {
  currency: string;
  succeeded: number;
  failed: number;
}

export interface PaymentPage extends Paged<PaymentRow> {
  totals: PaymentTotal[];
}

export interface PaymentSearch {
  from?: string | null;
  to?: string | null;
  status?: string | null;
  companyId?: number | null;
  page: number;
  size: number;
}

export type StripeEventStatus = 'PROCESSED' | 'IGNORED' | 'FAILED';

export interface StripeEventRow {
  id: number;
  eventId: string;
  type: string;
  status: StripeEventStatus;
  error: string | null;
  attempts: number;
  customerId: string | null;
  email: string | null;
  companyId: number | null;
  companyName: string | null;
  receivedAt: string;
  createdAt: string | null;
}

export interface StripeEventSearch {
  status?: StripeEventStatus | null;
  page: number;
  size: number;
}

/** PLATFORM: what platform owners did. COMPANY: what happened inside the companies. */
export type AuditSource = 'PLATFORM' | 'COMPANY';

export interface AuditRow {
  id: number;
  at: string;
  actor: string | null;
  action: string;
  companyId: number | null;
  companyName: string | null;
  target: string | null;
  reason: string | null;
  details: string | null;
}

export interface AuditSearch {
  source: AuditSource;
  companyId?: number | null;
  from?: string | null;
  to?: string | null;
  page: number;
  size: number;
}

// --- System ---

export interface PlatformHealth {
  database: { ok: boolean; ms: number | null };
  stripe: { ok: boolean; error: string | null };
  mail: { configured: boolean };
  serverTime: string;
  jvmTimeZone: string;
  startedAt: string;
  memoryUsedMb: number;
  memoryMaxMb: number;
  lastStripeEventAt: string | null;
  lastPunchAt: string | null;
}

export interface DataCheck {
  code: string;
  severity: Severity;
  title: string;
  explanation: string;
  count: number;
  rows: { companyId: number | null; companyName: string | null; detail: string }[];
}
