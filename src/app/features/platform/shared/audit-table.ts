import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuditRow } from '../../../core/models/platform.models';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';
import { statusLabel } from './status-badge';

// The ones that do not read well word by word
const ACTIONS: Record<string, string> = {
  TOTP_SET_UP: 'Authenticator app set up',
  TOTP_RESET: 'Authenticator app removed',
  W4_UPDATED: 'W-4 updated',
};

/** "COMPANY_SUSPENDED" as "Company suspended". */
export function actionLabel(action: string): string {
  return ACTIONS[action] ?? statusLabel(action);
}

/** Who did what, when and why. */
@Component({
  selector: 'app-audit-table',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="overflow-x-auto">
      <table class="ui-table">
        <caption class="sr-only">{{ caption }}</caption>
        <thead>
          <tr>
            <th scope="col" class="sm:pl-6">When</th>
            <th scope="col">What</th>
            <th *ngIf="showCompany" scope="col">Company</th>
            <th scope="col">Who</th>
            <th scope="col" class="sm:pr-6">Reason and details</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows; track row.id) {
            <tr>
              <td class="whitespace-nowrap font-mono text-xs text-mist-300 sm:pl-6">{{ formatDateTime(row.at) }}</td>
              <td>
                <span class="font-medium text-white">{{ label(row.action) }}</span>
                <p *ngIf="row.target" class="mt-0.5 max-w-xs break-words text-xs text-mist-400">{{ row.target }}</p>
              </td>
              <td *ngIf="showCompany">
                @if (row.companyId !== null) {
                  <a [routerLink]="['/platform/companies', row.companyId]" class="ui-link">{{ row.companyName || 'Company #' + row.companyId }}</a>
                } @else {
                  <span class="text-mist-400">--</span>
                }
              </td>
              <td class="break-words text-mist-300">{{ row.actor || 'System' }}</td>
              <td class="min-w-[14rem] sm:pr-6">
                <p *ngIf="row.reason" class="max-w-md break-words">{{ row.reason }}</p>
                <p *ngIf="row.details" class="max-w-md whitespace-pre-line break-words text-xs text-mist-400">{{ row.details }}</p>
                <span *ngIf="!row.reason && !row.details" class="text-mist-400">--</span>
              </td>
            </tr>
          } @empty {
            <tr><td [attr.colspan]="showCompany ? 5 : 4" class="ui-empty">{{ emptyText }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class AuditTableComponent {
  @Input() rows: AuditRow[] = [];
  @Input() showCompany = false;
  @Input() caption = 'Activity';
  @Input() emptyText = 'Nothing has been recorded.';

  readonly formatDateTime = formatUtcDateTime;
  readonly label = actionLabel;
}
