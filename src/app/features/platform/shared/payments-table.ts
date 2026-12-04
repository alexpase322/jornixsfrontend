import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PaymentRow } from '../../../core/models/platform.models';
import { formatUtcDate, money } from './format';
import { StatusBadgeComponent } from './status-badge';

/** Payments Jornixs received, or could not collect. */
@Component({
  selector: 'app-payments-table',
  standalone: true,
  imports: [CommonModule, RouterLink, StatusBadgeComponent],
  template: `
    <div class="overflow-x-auto">
      <table class="ui-table">
        <caption class="sr-only">Payments</caption>
        <thead>
          <tr>
            <th scope="col" class="sm:pl-6">Date</th>
            <th scope="col" class="text-right">Amount</th>
            <th scope="col">Status</th>
            <th *ngIf="showCompany" scope="col">Company</th>
            <th scope="col">E-mail</th>
            <th scope="col" class="sm:pr-6">Invoice</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows; track row.id) {
            <tr>
              <td class="whitespace-nowrap font-mono text-mist-300 sm:pl-6">{{ formatDate(row.date) }}</td>
              <td class="whitespace-nowrap text-right font-mono text-white">{{ money(row.amount, row.currency) }}</td>
              <td><app-status-badge [status]="row.status" /></td>
              <td *ngIf="showCompany">
                @if (row.companyId !== null) {
                  <a [routerLink]="['/platform/companies', row.companyId]" class="ui-link">{{ row.companyName || 'Company #' + row.companyId }}</a>
                } @else {
                  <span class="text-mist-400">Unknown</span>
                }
              </td>
              <td class="text-mist-300">{{ row.customerEmail || '--' }}</td>
              <td class="font-mono text-xs text-mist-400 sm:pr-6">{{ row.invoiceId || '--' }}</td>
            </tr>
          } @empty {
            <tr><td [attr.colspan]="showCompany ? 6 : 5" class="ui-empty">{{ emptyText }}</td></tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class PaymentsTableComponent {
  @Input() rows: PaymentRow[] = [];
  @Input() showCompany = false;
  @Input() emptyText = 'No payments recorded.';

  readonly money = money;
  readonly formatDate = formatUtcDate;
}
