import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { NotificationService } from '../../../core/services/notification';
import { PlatformService } from '../../../core/services/platform';
import { PlatformCompany, PlatformPlan, PlatformSubscription } from '../../../core/models/platform.models';
import { DatePickerDirective } from '../../../shared/directives/date-picker';
import { apiErrorMessage } from '../../../shared/utils/download';
import { ConfirmDialogComponent } from '../shared/confirm-dialog';
import { addDays, companyToday, describePlan, formatUtcDate } from '../shared/format';

export type SubscriptionActionKind = 'sync' | 'change-plan' | 'cancel' | 'resume' | 'extend-trial' | 'link';

const TRIAL_MAX_DAYS = 60;

interface Texts {
  title: string;
  message: string;
  confirmLabel: string;
  /** Said when it is done. */
  done: string;
}

/** Dialog of one action on the subscription of a company. */
@Component({
  selector: 'app-subscription-action',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ConfirmDialogComponent, DatePickerDirective],
  template: `
    <app-confirm-dialog [title]="texts.title" [message]="texts.message" [confirmLabel]="texts.confirmLabel"
      [danger]="kind === 'cancel'" [typeName]="kind === 'cancel' ? company.name : null" [askReason]="kind !== 'sync'"
      [blocked]="blocked()" [busy]="busy()" [error]="error()" (confirmed)="run($event)" (closed)="closed.emit()">

      @if (kind === 'change-plan') {
        <div [formGroup]="planForm">
          <label for="new-plan" class="ui-label">New plan</label>
          <select id="new-plan" formControlName="priceId" class="form-input">
            <option value="" disabled>{{ plans() ? 'Choose a plan' : 'Loading plans...' }}</option>
            @for (plan of plans() ?? []; track plan.priceId) {
              <option [value]="plan.priceId">{{ describe(plan) }}</option>
            }
          </select>
          <p *ngIf="plansError()" class="ui-field-error" role="alert">{{ plansError() }}</p>
          <div *ngIf="tooSmall() as plan" class="ui-alert ui-alert-warning mt-4" role="status">
            The company has {{ company.workersTotal }} workers and {{ plan.name }} allows {{ plan.workerLimit }}. Its workers stay, but it cannot invite more.
          </div>
        </div>
      }

      @if (kind === 'extend-trial') {
        <div [formGroup]="trialForm">
          <label for="trial-until" class="ui-label">New last day of the trial</label>
          <input id="trial-until" appDatePicker formControlName="until" type="text" class="form-input cursor-pointer sm:max-w-xs" autocomplete="off" aria-describedby="trial-until-hint">
          <p id="trial-until-hint" class="ui-hint">A later day than now, up to {{ lastTrialDay | date:'MM/dd/yyyy' }} ({{ maxDays }} days from today).</p>
          <p *ngIf="trialForm.value.until && !trialDayValid()" class="ui-field-error">Choose a day in that range.</p>
        </div>
      }

      @if (kind === 'link') {
        <div [formGroup]="linkForm">
          <label for="subscription-id" class="ui-label">Stripe subscription id</label>
          <input id="subscription-id" type="text" formControlName="subscriptionId" class="form-input font-mono" placeholder="sub_..." autocomplete="off" autocapitalize="off" spellcheck="false">
          <p *ngIf="linkForm.invalid && linkForm.touched" class="ui-field-error">It starts with sub_ and has only letters and numbers.</p>
        </div>
      }
    </app-confirm-dialog>
  `,
})
export class SubscriptionActionComponent implements OnInit {
  private platform = inject(PlatformService);
  private notifications = inject(NotificationService);
  private fb = inject(FormBuilder);

  @Input({ required: true }) kind!: SubscriptionActionKind;
  @Input({ required: true }) company!: PlatformCompany;
  @Input() subscription: PlatformSubscription | null = null;

  /** What the subscription is now. */
  @Output() done = new EventEmitter<PlatformSubscription>();
  @Output() closed = new EventEmitter<void>();

  busy = signal(false);
  error = signal<string | null>(null);
  plans = signal<PlatformPlan[] | null>(null);
  plansError = signal<string | null>(null);

  texts: Texts = { title: '', message: '', confirmLabel: '', done: '' };
  // Dates sent to the API are UTC days
  private readonly today = companyToday(null);
  readonly describe = describePlan;
  readonly maxDays = TRIAL_MAX_DAYS;
  readonly lastTrialDay = addDays(this.today, TRIAL_MAX_DAYS);

  planForm = this.fb.nonNullable.group({ priceId: ['', Validators.required] });
  trialForm = this.fb.nonNullable.group({ until: ['', Validators.required] });
  linkForm = this.fb.nonNullable.group({ subscriptionId: ['', [Validators.required, Validators.pattern(/^\s*sub_[A-Za-z0-9]+\s*$/)]] });

  ngOnInit(): void {
    this.texts = this.textsOf(this.kind);
    if (this.kind === 'change-plan') {
      this.loadPlans();
    }
  }

  private loadPlans(): void {
    this.platform.getPlans().subscribe({
      next: plans => this.plans.set(plans.filter(plan => plan.priceId !== this.subscription?.priceId)),
      error: async err => this.plansError.set(await apiErrorMessage(err, 'The plans could not be loaded.'))
    });
  }

  /** The chosen plan, when the company already has more workers than it allows. */
  tooSmall(): PlatformPlan | null {
    const plan = this.plans()?.find(item => item.priceId === this.planForm.getRawValue().priceId);
    return plan && plan.workerLimit !== null && plan.workerLimit < this.company.workersTotal ? plan : null;
  }

  /** After today and after the day the trial ends now, 60 days at most. */
  trialDayValid(): boolean {
    const { until } = this.trialForm.getRawValue();
    const trialEnd = this.subscription?.trialEnd?.slice(0, 10) ?? '';
    return until > this.today && until > trialEnd && until <= this.lastTrialDay;
  }

  blocked(): boolean {
    switch (this.kind) {
      case 'change-plan':
        return this.planForm.invalid;
      case 'extend-trial':
        return !this.trialDayValid();
      case 'link':
        return this.linkForm.invalid;
      default:
        return false;
    }
  }

  run(reason: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.request(reason).subscribe({
      next: subscription => {
        this.notifications.success(this.texts.done);
        this.done.emit(subscription);
      },
      error: async err => {
        this.busy.set(false);
        this.error.set(await apiErrorMessage(err, 'It could not be done. Please try again.'));
      }
    });
  }

  private request(reason: string): Observable<PlatformSubscription> {
    const id = this.company.id;
    switch (this.kind) {
      case 'sync':
        return this.platform.syncSubscription(id);
      case 'change-plan':
        return this.platform.changePlan(id, this.planForm.getRawValue().priceId, reason);
      case 'cancel':
        return this.platform.cancelSubscription(id, reason);
      case 'resume':
        return this.platform.resumeSubscription(id, reason);
      case 'extend-trial':
        return this.platform.extendTrial(id, this.trialForm.getRawValue().until, reason);
      case 'link':
        return this.platform.linkSubscription(id, this.linkForm.getRawValue().subscriptionId.trim(), reason);
    }
  }

  private textsOf(kind: SubscriptionActionKind): Texts {
    const { name, stripeSubscriptionId } = this.company;
    const end = this.subscription?.currentPeriodEnd ? ` (${formatUtcDate(this.subscription.currentPeriodEnd)})` : '';
    switch (kind) {
      case 'sync':
        return {
          title: 'Sync with Stripe',
          message: `The plan and status of ${name} are read again from Stripe and saved in Jornixs. Nothing changes in Stripe.`,
          confirmLabel: 'Sync',
          done: 'Synced with Stripe',
        };
      case 'change-plan':
        return {
          title: 'Change plan',
          message: 'The plan changes in Stripe now. Stripe prorates it: what is left of the current period is charged, or credited, on an invoice. '
            + 'Between monthly and yearly, Stripe starts a new period and can charge it at once.',
          confirmLabel: 'Change plan',
          done: 'Plan changed',
        };
      case 'cancel':
        return {
          title: 'Cancel subscription',
          message: `The subscription of ${name} ends with its current period${end} and is not charged again. Until then it can be resumed; after it, the company cannot sign in.\n`
            + 'To cancel at once, or to refund a payment, use Stripe.',
          confirmLabel: 'Cancel at period end',
          done: 'The subscription ends with its period',
        };
      case 'resume':
        return {
          title: 'Resume subscription',
          message: `The cancellation is taken back: ${name} keeps its subscription and Stripe charges it again when the current period ends${end}.`,
          confirmLabel: 'Resume subscription',
          done: 'Subscription resumed',
        };
      case 'extend-trial': {
        const trialEnd = this.subscription?.trialEnd;
        return {
          title: 'Extend trial',
          message: `${trialEnd ? `The trial ends on ${formatUtcDate(trialEnd)}. ` : ''}Stripe charges ${name} for the first time when the trial ends, so that charge moves to the day you choose.`,
          confirmLabel: 'Extend trial',
          done: 'Trial extended',
        };
      }
      case 'link':
        return {
          title: 'Link a subscription',
          message: `${name} takes its plan and status from this Stripe subscription from now on`
            + `${stripeSubscriptionId ? `, instead of ${stripeSubscriptionId}, which is not canceled in Stripe` : ''}. It must exist and belong to no other company.`,
          confirmLabel: 'Link subscription',
          done: 'Subscription linked',
        };
    }
  }
}
