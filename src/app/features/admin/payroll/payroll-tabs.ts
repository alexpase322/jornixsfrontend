import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Section header shared by the W-2 payroll screens. */
@Component({
  selector: 'app-payroll-tabs',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header>
      <p class="ui-eyebrow">Payroll</p>
      <h1 class="ui-title">W-2 Payroll</h1>
      <p class="ui-subtitle">
        Jornixs calculates pay, taxes and forms for your W-2 employees. You pay your employees and send the taxes and forms yourself.
      </p>
      <nav class="ui-tabs mt-6" aria-label="W-2 payroll sections">
        <a routerLink="/admin/payroll" routerLinkActive="is-active" [routerLinkActiveOptions]="{ exact: true }" class="ui-tab">Run payroll</a>
        <a routerLink="/admin/payroll/history" routerLinkActive="is-active" class="ui-tab">History &amp; pay stubs</a>
        <a routerLink="/admin/payroll/forms" routerLinkActive="is-active" class="ui-tab">Tax forms</a>
        <a routerLink="/admin/payroll/settings" routerLinkActive="is-active" class="ui-tab">Settings</a>
      </nav>
    </header>
  `,
})
export class PayrollTabsComponent {}
