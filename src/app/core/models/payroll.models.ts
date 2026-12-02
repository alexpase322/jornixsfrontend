// Types shared by the W-2 payroll screens. They mirror the backend DTOs.

export type WorkerType = 'CONTRACTOR_1099' | 'EMPLOYEE_W2';
export type PayFrequency = 'WEEKLY' | 'BIWEEKLY' | 'SEMIMONTHLY' | 'MONTHLY';
export type FilingStatus = 'SINGLE_OR_MFS' | 'MARRIED_JOINTLY' | 'HEAD_OF_HOUSEHOLD';

export const WORKER_TYPE_LABELS: Record<WorkerType, string> = {
  CONTRACTOR_1099: '1099 contractor',
  EMPLOYEE_W2: 'W-2 employee',
};

export const PAY_FREQUENCY_LABELS: Record<PayFrequency, string> = {
  WEEKLY: 'Weekly (52 paychecks a year)',
  BIWEEKLY: 'Every two weeks (26 paychecks a year)',
  SEMIMONTHLY: 'Twice a month (24 paychecks a year)',
  MONTHLY: 'Monthly (12 paychecks a year)',
};

/** States with no state income tax on wages: the ones Jornixs payroll is built for today. */
export const NO_INCOME_TAX_STATES = ['AK', 'FL', 'NV', 'NH', 'SD', 'TN', 'TX', 'WA', 'WY'];

/** What the public registration screen learns from an invitation token. */
export interface RegistrationInfo {
  email: string;
  companyName: string;
  workerType: WorkerType;
}

/** The employee's answers on Form W-4. */
export interface W4Data {
  firstName: string;
  middleInitial?: string | null;
  lastName: string;
  streetAddress: string;
  cityStateZip: string;
  ssn: string;
  filingStatus: FilingStatus;
  multipleJobs: boolean;
  qualifyingChildrenAmount?: number | null;
  otherDependentsAmount?: number | null;
  dependentsTotal?: number | null;
  otherIncome?: number | null;
  deductions?: number | null;
  extraWithholding?: number | null;
  exempt: boolean;
  signedDate?: string | null;
}

export interface PayrollSettings {
  payFrequency: PayFrequency;
  stateCode: string | null;
  stateEmployerId: string | null;
  sutaRate: number | null;
  sutaWageBase: number | null;
  taxTablesYear?: number;
}

export interface PayrollAdjustment {
  workerId: number;
  otherEarnings?: number | null;
  otherEarningsDescription?: string | null;
  otherDeductions?: number | null;
  otherDeductionsDescription?: string | null;
}

export interface PayrollRunRequest {
  periodStart: string;
  periodEnd: string;
  payDate: string;
  adjustments: PayrollAdjustment[];
}

export interface PayStub {
  id: number | null;
  runId: number | null;
  workerId: number;
  employeeName: string;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  hourlyRate: number;
  hasW4: boolean;
  regularHours: number;
  overtimeHours: number;
  regularPay: number;
  overtimePay: number;
  otherEarnings: number;
  otherEarningsDescription: string | null;
  grossPay: number;
  federalIncomeTax: number;
  socialSecurityTax: number;
  medicareTax: number;
  additionalMedicareTax: number;
  totalEmployeeTaxes: number;
  otherDeductions: number;
  otherDeductionsDescription: string | null;
  netPay: number;
  employerSocialSecurity: number;
  employerMedicare: number;
  futaTax: number;
  sutaTax: number;
  totalEmployerTaxes: number;
}

export interface PayrollRun {
  id: number | null;
  finalized: boolean;
  periodStart: string;
  periodEnd: string;
  payDate: string;
  payFrequency: PayFrequency;
  createdAt: string | null;
  createdBy: string | null;
  deletable: boolean;
  employeeCount: number;
  totalGross: number;
  totalEmployeeTaxes: number;
  totalOtherDeductions: number;
  totalNet: number;
  totalEmployerTaxes: number;
  totalFederalDeposit: number;
  warnings: string[];
  stubs: PayStub[] | null;
}

export interface Form941 {
  year: number;
  quarter: number;
  officialFormAvailable: boolean;
  line1EmployeeCount: number;
  line2Wages: number;
  line3FederalIncomeTax: number;
  line5aWages: number;
  line5aTax: number;
  line5cWages: number;
  line5cTax: number;
  line5dWages: number;
  line5dTax: number;
  line5eTotal: number;
  line6TotalBeforeAdjustments: number;
  line7FractionsOfCents: number;
  line10TotalAfterAdjustments: number;
  line12TotalTaxes: number;
  line13Deposits: number | null;
  line14BalanceDue: number | null;
  line15Overpayment: number | null;
  under2500: boolean;
  month1Liability: number;
  month2Liability: number;
  month3Liability: number;
  notes: string[];
}

export interface Form940 {
  year: number;
  officialFormAvailable: boolean;
  stateCode: string | null;
  line3TotalPayments: number;
  line5PaymentsOver7000: number;
  line6Subtotal: number;
  line7TaxableFutaWages: number;
  line8FutaTax: number;
  line12TotalFutaTax: number;
  line13Deposits: number | null;
  line14BalanceDue: number | null;
  line15Overpayment: number | null;
  quarterlyBreakdownRequired: boolean;
  quarter1Liability: number;
  quarter2Liability: number;
  quarter3Liability: number;
  quarter4Liability: number;
  notes: string[];
}

export interface W2 {
  workerId: number | null;
  employeeName: string;
  ssnLast4: string | null;
  hasW4: boolean;
  box1Wages: number;
  box2FederalIncomeTax: number;
  box3SocialSecurityWages: number;
  box4SocialSecurityTax: number;
  box5MedicareWages: number;
  box6MedicareTax: number;
  box12QualifiedOvertime: number;
}

export interface W2Report {
  year: number;
  officialFormAvailable: boolean;
  employees: W2[];
  totals: W2;
  notes: string[];
}
