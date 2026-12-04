import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { NotificationService } from '../../../core/services/notification';
import { PlatformAuthService } from '../../../core/services/platform-auth';
import { apiErrorMessage } from '../../../shared/utils/download';
import { ConfirmDialogComponent } from '../shared/confirm-dialog';
import { RecoveryCodesComponent } from '../shared/recovery-codes';

const FEW = 3;

/** The one-use codes for the day the authenticator app is lost: how many are left, and new ones. */
@Component({
  selector: 'app-system-recovery',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ConfirmDialogComponent, RecoveryCodesComponent],
  templateUrl: './recovery-section.html',
})
export class RecoverySectionComponent implements OnInit, OnDestroy {
  private platformAuth = inject(PlatformAuthService);
  private notifications = inject(NotificationService);
  private request?: Subscription;

  left = signal<number | null>(null);
  isLoading = signal(true);
  loadError = signal<string | null>(null);

  asking = signal(false);
  isCreating = signal(false);
  createError = signal<string | null>(null);
  /** The new codes. They are not kept anywhere: once they are put away they cannot be seen again. */
  codes = signal<string[] | null>(null);

  code = new FormControl('', { nonNullable: true });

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
    this.request = this.platformAuth.me().subscribe({
      next: me => {
        this.left.set(me.recoveryCodesLeft);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load your recovery codes.'));
      }
    });
  }

  get few(): boolean {
    const left = this.left();
    return left !== null && left <= FEW;
  }

  ask(): void {
    this.code.reset();
    this.createError.set(null);
    this.asking.set(true);
  }

  create(): void {
    if (this.isCreating()) return;
    this.isCreating.set(true);
    this.createError.set(null);
    this.platformAuth.renewRecoveryCodes(this.code.value.trim()).subscribe({
      next: answer => {
        this.isCreating.set(false);
        this.asking.set(false);
        this.code.reset();
        this.codes.set(answer.recoveryCodes);
        this.left.set(answer.recoveryCodes.length);
        this.notifications.success('New recovery codes created');
      },
      error: async err => {
        this.isCreating.set(false);
        this.code.reset();
        this.createError.set(await apiErrorMessage(err, 'The codes could not be created. Please try again.'));
      }
    });
  }
}
