import { Routes } from '@angular/router';
import { platformGuard } from '../../core/guards/platform-guard';
import { PlatformRootComponent } from './platform-root';

/** Everything under /platform. Loaded on demand: nobody else downloads it. */
export const platformRoutes: Routes = [
  {
    path: '',
    component: PlatformRootComponent,
    children: [
      { path: 'login', loadComponent: () => import('./login/login').then(m => m.PlatformLoginComponent), title: 'Platform — Jornixs' },
      { path: 'reset-password', loadComponent: () => import('./reset-password/reset-password').then(m => m.PlatformResetPasswordComponent), title: 'Platform password — Jornixs' },
      {
        path: '',
        canActivate: [platformGuard],
        loadComponent: () => import('../../layout/platform-layout/platform-layout').then(m => m.PlatformLayoutComponent),
        children: [
          { path: '', pathMatch: 'full', loadComponent: () => import('./overview/overview').then(m => m.PlatformOverviewComponent), title: 'Platform overview — Jornixs' },
          { path: 'companies', loadComponent: () => import('./companies/companies').then(m => m.PlatformCompaniesComponent), title: 'Platform companies — Jornixs' },
          { path: 'companies/:id', loadComponent: () => import('./company/company').then(m => m.PlatformCompanyComponent), title: 'Platform company — Jornixs' },
          { path: 'users', loadComponent: () => import('./users/users').then(m => m.PlatformUsersComponent), title: 'Platform users — Jornixs' },
          { path: 'billing', loadComponent: () => import('./billing/billing').then(m => m.PlatformBillingComponent), title: 'Platform billing — Jornixs' },
          { path: 'audit', loadComponent: () => import('./audit/audit').then(m => m.PlatformAuditComponent), title: 'Platform audit — Jornixs' },
          { path: 'system', loadComponent: () => import('./system/system').then(m => m.PlatformSystemComponent), title: 'Platform system — Jornixs' },
          { path: '**', redirectTo: '/platform' }
        ]
      }
    ]
  }
];
