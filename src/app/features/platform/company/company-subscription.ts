import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { PlatformService } from '../../../core/services/platform';
import { PlatformCompany, PlatformCompanyDetail, PlatformSubscription } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { formatUtcDate, hasFreeAccess, money, safeUrl } from '../shared/format';
import { PaymentsTableComponent } from '../shared/payments-table';
import { StatusBadgeComponent, statusLabel } from '../shared/status-badge';
import { SubscriptionActionComponent, SubscriptionActionKind } from './subscription-action';

/** How Jornixs writes each status of Stripe; any other one is INACTIVE. */
const LOCAL_STATUS: Record<string, string> = {
  active: 'ACTIVE',
  trialing: 'TRIALING',
  canceled: 'CANCELED',
  past_due: 'PAST_DUE',
  unpaid: 'PAST_DUE',
};

interface Action {
  kind: SubscriptionActionKind;
  label: string;
  danger?: boolean;
}

/** The subscription of the company as Stripe has it, and what can be done with it. */
@Component({
  selector: 'app-company-subscription',
  standalone: true,
  imports: [CommonModule, StatusBadgeComponent, PaymentsTableComponent, SubscriptionActionComponent],
  templateUrl: './company-subscription.html',
})
export class CompanySubscriptionComponent implements OnInit, OnDestroy {
  private platform = inject(PlatformService);
  private request?: Subscription;

  @Input({ required: true }) detail!: PlatformCompanyDetail;

  /** The company changed. */
  @Output() changed = new EventEmitter<void>();

  subscription = signal<PlatformSubscription | null>(null);
  isLoading = signal(true);
  loadError = signal<string | null>(null);
  action = signal<SubscriptionActionKind | null>(null);

  readonly money = money;
  readonly formatDate = formatUtcDate;
  readonly safeUrl = safeUrl;
  readonly label = statusLabel;

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  load(): void {
    this.request?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set(null);
    this.request = this.platform.getSubscription(this.company.id).subscribe({
      next: subscription => {
        this.subscription.set(subscription);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the subscription.'));
      }
    });
  }

  get company(): PlatformCompany {
    return this.detail.company;
  }

  get hasFreeAccess(): boolean {
    return hasFreeAccess(this.company);
  }

  /** Stripe answered about the subscription of the company. */
  isReadable(subscription: PlatformSubscription): boolean {
    return subscription.linked && subscription.available;
  }

  /** What can be done now. Linking is always possible. */
  actions(subscription: PlatformSubscription): Action[] {
    if (!this.isReadable(subscription)) {
      return [];
    }
    const status = subscription.status?.toLowerCase() ?? '';
    const actions: Action[] = [{ kind: 'sync', label: 'Sync with Stripe' }];
    if (['active', 'trialing', 'past_due'].includes(status)) {
      actions.push({ kind: 'change-plan', label: 'Change plan' });
      if (status === 'trialing') {
        actions.push({ kind: 'extend-trial', label: 'Extend trial' });
      }
      actions.push(subscription.cancelAtPeriodEnd
        ? { kind: 'resume', label: 'Resume' }
        : { kind: 'cancel', label: 'Cancel', danger: true });
    }
    return actions;
  }

  /** Jornixs and Stripe do not say the same. */
  differs(subscription: PlatformSubscription): boolean {
    if (!this.isReadable(subscription) || !subscription.status) {
      return false;
    }
    const local = LOCAL_STATUS[subscription.status.toLowerCase()] ?? 'INACTIVE';
    return local !== this.company.subscriptionStatus
      || (!!subscription.priceId && !!this.company.planPriceId && subscription.priceId !== this.company.planPriceId);
  }

  afterAction(subscription: PlatformSubscription): void {
    this.action.set(null);
    this.request?.unsubscribe();
    this.subscription.set(subscription);
    this.isLoading.set(false);
    this.loadError.set(null);
    this.changed.emit();
  }
}
