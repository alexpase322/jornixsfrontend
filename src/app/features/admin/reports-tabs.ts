import { Component, Input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

/** Page header and tabs shared by the Reports screens. */
@Component({
  selector: 'app-reports-tabs',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header>
      <p class="ui-eyebrow">Reports</p>
      <h1 class="ui-title">{{ title }}</h1>
      <p class="ui-subtitle">{{ subtitle }}</p>
      <nav class="ui-tabs mt-6" aria-label="Report sections">
        <a routerLink="/admin/reports/payroll" routerLinkActive="is-active" class="ui-tab">Payroll reports</a>
        <a routerLink="/admin/reports/year-end" routerLinkActive="is-active" class="ui-tab">Year-end forms</a>
      </nav>
    </header>
  `,
})
export class ReportsTabsComponent {
  @Input() title = '';
  @Input() subtitle = '';
}
