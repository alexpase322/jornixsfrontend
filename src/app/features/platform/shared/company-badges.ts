import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PlatformCompanyRow } from '../../../core/models/platform.models';
import { StatusBadgeComponent } from './status-badge';
import { hasFreeAccess } from './format';

/** Where a company stands: suspended, its subscription, free access. */
@Component({
  selector: 'app-company-badges',
  standalone: true,
  imports: [CommonModule, StatusBadgeComponent],
  template: `
    <span class="inline-flex flex-wrap gap-1.5">
      @if (company.suspendedAt) {
        <app-status-badge status="SUSPENDED" />
      }
      <app-status-badge [status]="company.subscriptionStatus" [label]="company.subscriptionStatus ? null : 'No subscription'" />
      @if (freeAccess) {
        <span class="ui-badge ui-badge-info">Free until {{ company.freeAccessUntil | date:'MM/dd/yyyy' }}</span>
      }
    </span>
  `,
})
export class CompanyBadgesComponent {
  @Input({ required: true }) company!: PlatformCompanyRow;

  get freeAccess(): boolean {
    return hasFreeAccess(this.company);
  }
}
