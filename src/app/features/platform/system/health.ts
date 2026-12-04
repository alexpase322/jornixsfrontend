import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { NotificationService } from '../../../core/services/notification';
import { PlatformAuthService } from '../../../core/services/platform-auth';
import { PlatformService } from '../../../core/services/platform';
import { PlatformHealth } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';
import { ConfirmDialogComponent } from '../shared/confirm-dialog';
import { timeAgo } from '../shared/format';
import { StatusBadgeComponent } from '../shared/status-badge';

/** The server and what it depends on. */
@Component({
  selector: 'app-system-health',
  standalone: true,
  imports: [CommonModule, ConfirmDialogComponent, StatusBadgeComponent],
  templateUrl: './health.html',
})
export class HealthComponent implements OnInit, OnDestroy {
  private platform = inject(PlatformService);
  private platformAuth = inject(PlatformAuthService);
  private notifications = inject(NotificationService);
  private request?: Subscription;

  health = signal<PlatformHealth | null>(null);
  isLoading = signal(true);
  loadError = signal<string | null>(null);

  askingTest = signal(false);
  isSending = signal(false);
  sendError = signal<string | null>(null);

  readonly formatDateTime = formatUtcDateTime;
  readonly timeAgo = timeAgo;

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
    this.request = this.platform.getHealth().subscribe({
      next: health => {
        this.health.set(health);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'The server did not answer.'));
      }
    });
  }

  /** Where the test e-mail goes. */
  get email(): string {
    return this.platformAuth.email() ?? 'your address';
  }

  askTest(): void {
    this.sendError.set(null);
    this.askingTest.set(true);
  }

  /** The server waits for the mail server, so this can take a while. */
  sendTest(): void {
    if (this.isSending()) return;
    this.isSending.set(true);
    this.sendError.set(null);
    this.platform.sendTestEmail().subscribe({
      next: () => {
        this.isSending.set(false);
        this.askingTest.set(false);
        this.notifications.success(`Test e-mail sent to ${this.email}`);
      },
      error: async err => {
        this.isSending.set(false);
        this.sendError.set(await apiErrorMessage(err, 'The e-mail could not be sent.'));
      }
    });
  }
}
