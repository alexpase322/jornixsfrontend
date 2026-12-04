import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable } from 'rxjs';
import { NotificationService } from '../../../core/services/notification';
import { PlatformService } from '../../../core/services/platform';
import { PlatformUser } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { ConfirmDialogComponent } from './confirm-dialog';

export type UserActionKind = 'password-reset' | 'activate' | 'deactivate' | 'sign-out-phones' | 'resend-invitation' | 'email';

export const USER_ACTION_LABELS: Record<UserActionKind, string> = {
  'password-reset': 'Send password reset',
  'activate': 'Activate',
  'deactivate': 'Deactivate',
  'sign-out-phones': 'Sign out phones',
  'resend-invitation': 'Resend invitation',
  'email': 'Change e-mail',
};

/** What can be done with a user, by status. The server has the last word. */
export function userActions(user: Pick<PlatformUser, 'status' | 'role'>): UserActionKind[] {
  switch (user.status) {
    case 'ACTIVE':
      return user.role === 'WORKER'
        ? ['password-reset', 'email', 'sign-out-phones', 'deactivate']
        : ['password-reset', 'email', 'deactivate'];
    case 'INVITED':
      return ['resend-invitation', 'email'];
    case 'DEACTIVATED':
      return ['activate', 'email'];
  }
}

/** Dialog of one action on a user of any company. */
@Component({
  selector: 'app-user-action',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ConfirmDialogComponent],
  template: `
    <app-confirm-dialog [title]="title" [message]="message" [confirmLabel]="title" [danger]="kind === 'deactivate'"
      [blocked]="blocked()" [busy]="busy()" [error]="error()" (confirmed)="run($event)" (closed)="closed.emit()">
      @if (kind === 'email') {
        <div>
          <label for="new-email" class="ui-label">New e-mail</label>
          <input id="new-email" type="email" [formControl]="email" class="form-input" inputmode="email" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="255">
          <p *ngIf="email.invalid && email.touched" class="ui-field-error">Enter a valid e-mail address.</p>
          <p *ngIf="sameEmail()" class="ui-field-error">It is the e-mail they have now.</p>
        </div>
      }
    </app-confirm-dialog>
  `,
})
export class UserActionComponent implements OnInit {
  private platform = inject(PlatformService);
  private notifications = inject(NotificationService);

  @Input({ required: true }) kind!: UserActionKind;
  @Input({ required: true }) user!: PlatformUser;

  @Output() done = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();

  busy = signal(false);
  error = signal<string | null>(null);
  title = '';
  message = '';

  email = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] });

  ngOnInit(): void {
    this.title = USER_ACTION_LABELS[this.kind];
    this.message = this.messageOf(this.kind);
  }

  /** As the server does: what is written goes in lower case, and the one they have may not be. */
  sameEmail(): boolean {
    return this.email.value.trim().toLowerCase() === this.user.email;
  }

  blocked(): boolean {
    return this.kind === 'email' && (this.email.invalid || this.sameEmail());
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
    const id = this.user.id;
    switch (this.kind) {
      case 'password-reset':
        return this.platform.sendPasswordReset(id, reason);
      case 'activate':
        return this.platform.activateUser(id, reason);
      case 'deactivate':
        return this.platform.deactivateUser(id, reason);
      case 'sign-out-phones':
        return this.platform.signOutPhones(id, reason);
      case 'resend-invitation':
        return this.platform.resendUserInvitation(id, reason);
      case 'email':
        return this.platform.changeUserEmail(id, this.email.value.trim(), reason);
    }
  }

  private get name(): string {
    return this.user.fullName || this.user.email;
  }

  private messageOf(kind: UserActionKind): string {
    const { email, companyName } = this.user;
    switch (kind) {
      case 'password-reset':
        return `An e-mail with a link to choose a new password is sent to ${email}. The password they have now works until they change it.`;
      case 'activate':
        return `${this.name} can sign in to ${companyName} again.`;
      case 'deactivate':
        return `${this.name} can no longer sign in to ${companyName}. Nothing is deleted: their hours and pay stay, and they can be activated again.`;
      case 'sign-out-phones':
        return `Every phone ${this.name} uses to scan workplace signs is signed out. They sign in again the next time they scan.`;
      case 'resend-invitation':
        return `An e-mail with a link to register in ${companyName} is sent to ${email}.`;
      case 'email':
        return `The e-mail of ${this.name}, now ${email}, changes to the one you write, and they sign in with it.\n`
          + 'Their password reset links stop working, their phones are signed out, and both addresses get an e-mail about it.';
    }
  }

  private doneText(): string {
    switch (this.kind) {
      case 'password-reset':
        return `Password e-mail sent to ${this.user.email}`;
      case 'activate':
        return `${this.name} is active`;
      case 'deactivate':
        return `${this.name} is deactivated`;
      case 'sign-out-phones':
        return 'Phones signed out';
      case 'resend-invitation':
        return `Invitation sent to ${this.user.email}`;
      case 'email':
        return 'E-mail changed';
    }
  }
}
