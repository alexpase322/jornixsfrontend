import { Routes } from '@angular/router';
import { MainLayoutComponent } from './layout/main-layout/main-layout';
import { DashboardComponent } from './features/worker/dashboard/dashboard';
import { authGuard, roleGuard } from './core/guards/auth-guard';
import { WorkerListComponent } from './features/admin/worker-list/worker-list';
import { WorkerEditComponent } from './features/admin/worker-edit/worker-edit';
import { PayrollReportComponent } from './features/admin/payroll-report/payroll-report';
import { WorkerInviteComponent } from './features/admin/worker-invite/worker-invite';
import { LocationListComponent } from './features/admin/location-list/location-list';
import { LocationForm } from './features/admin/location-form/location-form';
import { ProfileComponent } from './features/profile/profile';
import { TimesheetApprovalComponent } from './features/admin/timesheet-approval/timesheet-approval';
import { DetailedReportComponent } from './features/admin/detailed-report/detailed-report';
import { TimesheetHistoryComponent } from './features/timesheet-history/timesheet-history';
import { LandingComponent } from './landing/landing';
import { CompanyInfoComponent } from './features/admin/company-info/company-info';

export const routes: Routes = [
  // Public routes (titles indexed by search engines / shown in browser tab).
  // Everything except the landing page is loaded on demand to keep the first download small.
  { path: '', component: LandingComponent, title: 'Jornixs — Workforce Time Tracking & Payroll Software' },
  { path: 'login', loadComponent: () => import('./auth/login/login').then(m => m.LoginComponent), title: 'Log in — Jornixs' },
  { path: 'complete-registration', loadComponent: () => import('./auth/complete-registration/complete-registration').then(m => m.CompleteRegistrationComponent), title: 'Complete your Registration — Jornixs' },
  { path: 'register-company', loadComponent: () => import('./auth/register-company/register-company').then(m => m.RegisterCompanyComponent), title: 'Register your Company — Jornixs' },
  { path: 'forgot-password', loadComponent: () => import('./auth/forgot-password/forgot-password').then(m => m.ForgotPasswordComponent), title: 'Forgot Password — Jornixs' },
  { path: 'reset-password', loadComponent: () => import('./auth/reset-password/reset-password').then(m => m.ResetPasswordComponent), title: 'Reset Password — Jornixs' },
  { path: 'payment/success', loadComponent: () => import('./features/payment/payment-success/payment-success').then(m => m.PaymentSuccess), title: 'Payment Successful — Jornixs' },

  // Scan sign of a workplace (QR or NFC): opened on the worker's phone, without any layout
  { path: 's/:token', loadComponent: () => import('./features/scan/scan').then(m => m.ScanComponent), title: 'Record your time — Jornixs' },

  // Worker routes
  {
    path: 'worker',
    component: MainLayoutComponent,
    canActivate: [authGuard, roleGuard('ROLE_TRABAJADOR')],
    children: [
      { path: 'dashboard', component: DashboardComponent, title: 'My Dashboard — Jornixs' },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      { path: 'reports/detailed', component: DetailedReportComponent, title: 'My Detailed Report — Jornixs', data: { breadcrumb: 'My Detailed Report' } },
      { path: 'paystubs', loadComponent: () => import('./features/worker/paystubs/paystubs').then(m => m.WorkerPayStubsComponent), title: 'My Pay Stubs — Jornixs', data: { breadcrumb: 'My Pay Stubs' } },
      { path: 'w4', loadComponent: () => import('./features/worker/my-w4/my-w4').then(m => m.MyW4Component), title: 'My Form W-4 — Jornixs', data: { breadcrumb: 'My Form W-4' } }
    ]
  },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      { path: 'profile', component: ProfileComponent, title: 'My Profile — Jornixs', data: { breadcrumb: 'My Profile' } },
      { path: 'timesheet-history', component: TimesheetHistoryComponent, title: 'Timesheets — Jornixs', data: { breadcrumb: 'Timesheets' } }
    ]
  },

  // Admin routes
  {
    path: 'admin',
    component: MainLayoutComponent,
    canActivate: [authGuard, roleGuard('ROLE_ADMINISTRADOR')],
    children: [
      { path: 'dashboard', loadComponent: () => import('./features/admin/dashboard/dashboard').then(m => m.AdminDashboardComponent), title: 'Admin Dashboard — Jornixs', data: { breadcrumb: 'Dashboard' } },
      { path: 'workers', component: WorkerListComponent, title: 'Workers — Jornixs', data: { breadcrumb: 'Workers' } },
      { path: 'workers/:id/edit', component: WorkerEditComponent, title: 'Edit Worker — Jornixs', data: { breadcrumb: 'Edit Worker' } },
      { path: 'reports/payroll', component: PayrollReportComponent, title: 'Payroll Reports — Jornixs', data: { breadcrumb: 'Payroll Report' } },
      { path: 'reports/year-end', loadComponent: () => import('./features/admin/year-end/year-end-forms').then(m => m.YearEndFormsComponent), title: 'Year-end Forms — Jornixs', data: { breadcrumb: 'Year-end Forms' } },
      { path: 'workers/invite', component: WorkerInviteComponent, title: 'Invite Worker — Jornixs', data: { breadcrumb: 'Invite Worker' } },
      { path: 'locations', component: LocationListComponent, title: 'Workplaces — Jornixs', data: { breadcrumb: 'Workplaces' } },
      { path: 'locations/new', component: LocationForm, title: 'New Workplace — Jornixs', data: { breadcrumb: 'New Workplace' } },
      { path: 'locations/:id/edit', component: LocationForm, title: 'Edit Workplace — Jornixs', data: { breadcrumb: 'Edit Workplace' } },
      { path: 'approvals', component: TimesheetApprovalComponent, title: 'Timesheet Approvals — Jornixs', data: { breadcrumb: 'Approvals' } },
      { path: 'attention', loadComponent: () => import('./features/admin/attention/attention').then(m => m.AttentionComponent), title: 'Needs Attention — Jornixs', data: { breadcrumb: 'Needs attention' } },
      { path: 'reports/detailed/:workerId', component: DetailedReportComponent, title: 'Detailed Report — Jornixs', data: { breadcrumb: 'Detailed Report' } },
      { path: 'company', component: CompanyInfoComponent, title: 'Company Settings — Jornixs', data: { breadcrumb: 'Company' } },
      { path: 'workers/:id/w4', loadComponent: () => import('./features/admin/worker-w4/worker-w4').then(m => m.WorkerW4Component), title: 'Form W-4 — Jornixs', data: { breadcrumb: 'Form W-4' } },
      { path: 'payroll', loadComponent: () => import('./features/admin/payroll/payroll-run').then(m => m.PayrollRunComponent), title: 'Run W-2 Payroll — Jornixs', data: { breadcrumb: 'W-2 Payroll' } },
      { path: 'payroll/history', loadComponent: () => import('./features/admin/payroll/payroll-history').then(m => m.PayrollHistoryComponent), title: 'Payroll History — Jornixs', data: { breadcrumb: 'Payroll History' } },
      { path: 'payroll/forms', loadComponent: () => import('./features/admin/payroll/payroll-forms').then(m => m.PayrollFormsComponent), title: 'Tax Forms — Jornixs', data: { breadcrumb: 'Tax Forms' } },
      { path: 'payroll/settings', loadComponent: () => import('./features/admin/payroll/payroll-settings').then(m => m.PayrollSettingsComponent), title: 'Payroll Settings — Jornixs', data: { breadcrumb: 'Payroll Settings' } },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' }
    ]
  },

  // Platform panel: private, with its own sign-in
  { path: 'platform', loadChildren: () => import('./features/platform/platform.routes').then(m => m.platformRoutes) },

  { path: '**', redirectTo: 'login', pathMatch: 'full' }
];
