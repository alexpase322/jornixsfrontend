import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { InvitationsComponent } from './invitations';
import { PaymentsComponent } from './payments';
import { StripeEventsComponent } from './stripe-events';
import { UnlinkedComponent } from './unlinked';

// The overview links to these: /platform/billing?tab=events
const TABS = [
  { id: 'payments', label: 'Payments' },
  { id: 'invitations', label: 'Invitations' },
  { id: 'unlinked', label: 'Paid without account' },
  { id: 'events', label: 'Stripe events' },
] as const;

type Tab = (typeof TABS)[number]['id'];

/** Money, and the customers that are between paying and registering. */
@Component({
  selector: 'app-platform-billing',
  standalone: true,
  imports: [CommonModule, RouterLink, PaymentsComponent, InvitationsComponent, UnlinkedComponent, StripeEventsComponent],
  template: `
    <div class="space-y-6">
      <header class="ui-page-header !mb-0">
        <div>
          <p class="ui-eyebrow">Platform</p>
          <h1 class="ui-title">Billing</h1>
          <p class="ui-subtitle">What was paid, who has not registered yet, and what Stripe told Jornixs.</p>
        </div>
      </header>

      <nav class="ui-tabs" aria-label="Billing sections">
        @for (item of tabs; track item.id) {
          <!-- Filters belong to their tab: another one starts without them -->
          <a [routerLink]="[]" [queryParams]="{ tab: item.id === 'payments' ? null : item.id }" [queryParamsHandling]="tab() === item.id ? 'merge' : null"
             class="ui-tab" [class.is-active]="tab() === item.id" [attr.aria-current]="tab() === item.id ? 'page' : null">{{ item.label }}</a>
        }
      </nav>

      @switch (tab()) {
        @case ('payments') {
          <app-billing-payments class="block" />
        }
        @case ('invitations') {
          <app-billing-invitations class="block" />
        }
        @case ('unlinked') {
          <app-billing-unlinked class="block" />
        }
        @case ('events') {
          <app-billing-events class="block" />
        }
      }
    </div>
  `,
})
export class PlatformBillingComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private params?: Subscription;

  tab = signal<Tab>('payments');

  readonly tabs = TABS;

  ngOnInit(): void {
    this.params = this.route.queryParamMap.subscribe(params => {
      this.tab.set(TABS.find(tab => tab.id === params.get('tab'))?.id ?? 'payments');
    });
  }

  ngOnDestroy(): void {
    this.params?.unsubscribe();
  }
}
