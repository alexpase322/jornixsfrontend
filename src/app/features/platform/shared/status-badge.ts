import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

// Subscriptions (ours and Stripe's), users, payments, invoices, Stripe events, invitations and severities.
// Anything else is neutral.
const CLASSES: Record<string, string> = {
  ACTIVE: 'ui-badge-success',
  SUCCEEDED: 'ui-badge-success',
  PAID: 'ui-badge-success',
  PROCESSED: 'ui-badge-success',
  OK: 'ui-badge-success',
  TRIALING: 'ui-badge-info',
  TRIAL_STARTED: 'ui-badge-info',
  INVITED: 'ui-badge-info',
  OPEN: 'ui-badge-info',
  FREE_ACCESS: 'ui-badge-info',
  INFO: 'ui-badge-info',
  PAST_DUE: 'ui-badge-warning',
  INCOMPLETE: 'ui-badge-warning',
  EXPIRED: 'ui-badge-warning',
  WARNING: 'ui-badge-warning',
  CANCELED: 'ui-badge-danger',
  UNPAID: 'ui-badge-danger',
  INCOMPLETE_EXPIRED: 'ui-badge-danger',
  FAILED: 'ui-badge-danger',
  UNCOLLECTIBLE: 'ui-badge-danger',
  SUSPENDED: 'ui-badge-danger',
  DANGER: 'ui-badge-danger',
};

/** Color of a status, in capitals or not. */
export function statusBadgeClass(status: string | null | undefined): string {
  return CLASSES[(status ?? '').toUpperCase()] ?? 'ui-badge-neutral';
}

/** "PAST_DUE" as "Past due". */
export function statusLabel(status: string | null | undefined): string {
  const words = (status ?? '').replaceAll('_', ' ').trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Unknown';
}

/** Status of anything in the panel. "label" replaces the words, not the color. */
@Component({
  selector: 'app-status-badge',
  standalone: true,
  imports: [CommonModule],
  template: `<span class="ui-badge whitespace-nowrap" [ngClass]="badgeClass">{{ text }}</span>`,
})
export class StatusBadgeComponent {
  @Input() status: string | null | undefined = null;
  @Input() label: string | null = null;

  get badgeClass(): string {
    return statusBadgeClass(this.status);
  }

  get text(): string {
    return this.label ?? statusLabel(this.status);
  }
}
