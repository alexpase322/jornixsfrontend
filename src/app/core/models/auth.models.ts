import { W4Data } from './payroll.models';

export interface AuthResponse {
  token: string;
}

export interface LoginRequest {
  email:    string;
  password: string;
}

export interface CompanyRegistrationRequest {
  token: string;
  companyName:          string;
  companyAddress:       string;
  companyPhoneNumber?:  string;
  ein:                  string;
  adminFullName:        string;
  adminEmail:           string;
  adminPassword:        string;
  workLatitude?:        number;
  workLongitude?:       number;
  geofenceRadiusMeters?: number;
  logoUrl?:             string;
}

export interface PayrollEntry {
  workerId: number;
  workerName: string;
  hourlyRate: number;
  totalHours: number;
  totalToPay: number;
}

export interface PayrollReport {
  startDate: string;
  endDate: string;
  payrollEntries: PayrollEntry[];
  grandTotalHours: number;
  grandTotalAmount: number;
}

export interface RegistrationCompletionRequest {
  token: string;
  password: string;
  // 1099 contractors (W-9 information)
  fullName?: string;
  streetAddress?: string;
  cityStateZip?: string;
  ssn?: string;
  // W-2 employees (Form W-4)
  w4?: W4Data;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  newPassword: string;
}
// Aquí añadiríamos las demás interfaces que necesitemos...