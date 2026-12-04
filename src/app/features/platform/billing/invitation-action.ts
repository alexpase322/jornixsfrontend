import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { NotificationService } from '../../../core/services/notification';
import { PlatformService } from '../../../core/services/platform';
import { PlatformInvitation, PlatformPlan, UnlinkedSubscription } from '../../../core/models/platform.models';
import { DatePickerDirective } from '../../../shared/directives/date-picker';
import { apiErrorMessage } from '../../../shared/utils/download';
import { ConfirmDialogComponent } from '../shared/confirm-dialog';
import { companyToday, describePlan } from '../shared/format';

/** Invite a company for free, do something with an invitation, or invite who already pays. */
export type InvitationAction =
  | { kind: 'create' }
  | { kind: 'resend' | 'cancel'; invitation: PlatformInvitation }
  | { kind: 'unlinked'; subscription: UnlinkedSubscription };

interface Texts {
  title: string;
  message: string;
  confirmLabel: string;
}

/** Dialog of one action on the invitations of companies that have not registered. */
@Component({
  selector: 'app-invitation-action',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ConfirmDialogComponent, DatePickerDirective],
  template: `
    <app-confirm-dialog [title]="texts.title" [message]="texts.message" [confirmLabel]="texts.confirmLabel" [danger]="action.kind === 'cancel'"
      [blocked]="blocked()" [busy]="busy()" [error]="error()" (confirmed)="run($event)" (closed)="closed.emit()">

      @if (action.kind === 'create') {
        <div [formGroup]="form" class="space-y-5">
          <div>
            <label for="invite-email" class="ui-label">E-mail of its administrator</label>
            <input id="invite-email" type="email" formControlName="email" class="form-input" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="255">
            <p *ngIf="form.controls.email.invalid && form.controls.email.touched" class="ui-field-error">Enter a valid e-mail address.</p>
          </div>
          <div>
            <label for="invite-plan" class="ui-label">Plan</label>
            <select id="invite-plan" formControlName="priceId" class="form-input" aria-describedby="invite-plan-hint">
              <option value="" disabled>{{ plans() ? 'Choose a plan' : 'Loading plans...' }}</option>
              @for (plan of plans() ?? []; track plan.priceId) {
                <option [value]="plan.priceId">{{ describe(plan) }}</option>
              }
            </select>
            <p id="invite-plan-hint" class="ui-hint">Its limit of workers applies. Nothing is charged.</p>
            <p *ngIf="plansError()" class="ui-field-error" role="alert">{{ plansError() }}</p>
          </div>
          <div>
            <label for="invite-until" class="ui-label">Free until (included)</label>
            <input id="invite-until" appDatePicker formControlName="freeAccessUntil" type="text" class="form-input cursor-pointer sm:max-w-xs" autocomplete="off">
            <p *ngIf="form.value.freeAccessUntil && form.value.freeAccessUntil < today" class="ui-field-error">Choose today or a later day.</p>
          </div>
        </div>
      }

      @if (inUse; as email) {
        <div class="ui-alert ui-alert-warning">
          Somebody already uses {{ email }} in Jornixs, so it cannot register a company. Change the e-mail of that user first.
        </div>
      }
    </app-confirm-dialog>
  `,
})
export class InvitationActionComponent implements OnInit {
  private platform = inject(PlatformService);
  private notifications = inject(NotificationService);
  private fb = inject(FormBuilder);

  @Input({ required: true }) action!: InvitationAction;

  @Output() done = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();

  busy = signal(false);
  error = signal<string | null>(null);
  plans = signal<PlatformPlan[] | null>(null);
  plansError = signal<string | null>(null);

  texts: Texts = { title: '', message: '', confirmLabel: '' };
  // The company has no time zone yet: its days are UTC
  readonly today = companyToday(null);
  readonly describe = describePlan;

  form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    priceId: ['', Validators.required],
    freeAccessUntil: ['', Validators.required],
  });

  ngOnInit(): void {
    this.texts = this.textsOf(this.action);
    if (this.action.kind === 'create') {
      this.platform.getPlans().subscribe({
        next: plans => this.plans.set(plans),
        error: async err => this.plansError.set(await apiErrorMessage(err, 'The plans could not be loaded.'))
      });
    }
  }

  /** The e-mail of an invitation that cannot be used, or null. */
  get inUse(): string | null {
    return this.action.kind === 'resend' && this.action.invitation.emailInUse ? this.action.invitation.email : null;
  }

  blocked(): boolean {
    return this.action.kind === 'create' && (this.form.invalid || this.form.getRawValue().freeAccessUntil < this.today);
  }

  run(reason: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.request(reason).subscribe({
      next: () => {
        this.notifications.success(this.doneText());
        this.done.emit();
      },
      error: async err => {
        this.busy.set(false);
        this.error.set(await apiErrorMessage(err, 'It could not be done. Please try again.'));
      }
    });
  }

  private request(reason: string): Observable<void> {
    switch (this.action.kind) {
      case 'create': {
        const { email, priceId, freeAccessUntil } = this.form.getRawValue();
        return this.platform.createInvitation({ email: email.trim(), priceId, freeAccessUntil, reason });
      }
      case 'resend':
        return this.platform.resendInvitation(this.action.invitation.id, reason);
      case 'cancel':
        return this.platform.cancelInvitation(this.action.invitation.id, reason);
      case 'unlinked':
        return this.platform.inviteUnlinked(this.action.subscription.subscriptionId, reason);
    }
  }

  private doneText(): string {
    switch (this.action.kind) {
      case 'create':
        return `Invitation sent to ${this.form.getRawValue().email.trim()}`;
      case 'resend':
        return `Invitation sent to ${this.action.invitation.email}`;
      case 'cancel':
        return 'Invitation canceled';
      case 'unlinked':
        return `Invitation sent to ${this.action.subscription.email}`;
    }
  }

  private textsOf(action: InvitationAction): Texts {
    switch (action.kind) {
      case 'create':
        return {
          title: 'Invite a company',
          message: 'An e-mail with a link to register a company is sent to the address you write. The link works for 7 days.\n'
            + 'The company can be used without paying through the day you choose. After it, nobody in it can sign in without an active Stripe subscription or more free access.',
          confirmLabel: 'Send invitation',
        };
      case 'resend':
        return {
          title: 'Resend invitation',
          message: `An e-mail with a new link to register is sent to ${action.invitation.email}. It works for 7 days, and the links sent before stop working.`,
          confirmLabel: 'Resend invitation',
        };
      case 'cancel':
        return {
          title: 'Cancel invitation',
          message: `The link sent to ${action.invitation.email} stops working and the invitation leaves this list. Nobody is told. The same address can be invited again.`,
          confirmLabel: 'Yes, cancel it',
        };
      case 'unlinked': {
        const { email, subscriptionId, planName } = action.subscription;
        return {
          title: 'Send invitation',
          message: `An e-mail with a link to register a company is sent to ${email}. The link works for 7 days.\n`
            + `The company they register takes the subscription they already have (${planName ? `${planName}, ` : ''}${subscriptionId}). Nothing changes in Stripe.`,
          confirmLabel: 'Send invitation',
        };
      }
    }
  }
}
