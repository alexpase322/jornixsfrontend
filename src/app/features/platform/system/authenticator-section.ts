import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { NotificationService } from '../../../core/services/notification';
import { PlatformAuthService } from '../../../core/services/platform-auth';
import { apiErrorMessage } from '../../../shared/utils/download';
import { ConfirmDialogComponent } from '../shared/confirm-dialog';

const MESSAGE = 'The authenticator app and the recovery codes you have stop working, and every session of yours is closed, this one too.\n'
  + 'Then you sign in again with your password, scan a new QR code, and get new recovery codes. Have the phone with you.';

/** For another phone, or when the one there was is lost or stolen: the next sign-in sets up a new authenticator. */
@Component({
  selector: 'app-system-authenticator',
  standalone: true,
  imports: [ReactiveFormsModule, ConfirmDialogComponent],
  template: `
    <section class="ui-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6" aria-labelledby="authenticator-title">
      <div>
        <h2 id="authenticator-title" class="ui-h3">My authenticator app</h2>
        <p class="mt-1 max-w-2xl text-sm text-mist-400">For a new phone, or when the one you had is lost or stolen: the old one stops working.</p>
      </div>
      <button type="button" (click)="ask()" class="ui-btn ui-btn-secondary">Set up a new authenticator</button>
    </section>

    @if (asking()) {
      <app-confirm-dialog title="Set up a new authenticator" [message]="message" confirmLabel="Remove and sign in again" [danger]="true" [askReason]="false"
        [blocked]="!code.value.trim()" [busy]="busy()" [error]="error()" (confirmed)="reset()" (closed)="asking.set(false)">
        <div>
          <label for="authenticator-code" class="ui-label">Code of the authenticator app, or a recovery code</label>
          <input id="authenticator-code" type="text" [formControl]="code" class="form-input font-mono sm:max-w-xs" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" maxlength="64">
        </div>
      </app-confirm-dialog>
    }
  `,
})
export class AuthenticatorSectionComponent {
  private platformAuth = inject(PlatformAuthService);
  private notifications = inject(NotificationService);

  asking = signal(false);
  busy = signal(false);
  error = signal<string | null>(null);

  code = new FormControl('', { nonNullable: true });

  readonly message = MESSAGE;

  ask(): void {
    this.code.reset();
    this.error.set(null);
    this.asking.set(true);
  }

  /** Once it is done the page is left, so the dialog stays busy until then. */
  reset(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.platformAuth.resetTotp(this.code.value.trim()).subscribe({
      next: () => this.notifications.info('The old authenticator was removed. Sign in to set up the new one.', 10_000),
      error: async err => {
        this.busy.set(false);
        this.code.reset();
        this.error.set(await apiErrorMessage(err, 'The authenticator could not be removed. Please try again.'));
      }
    });
  }
}
