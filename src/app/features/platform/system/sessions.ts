import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { NotificationService } from '../../../core/services/notification';
import { PlatformAuthService } from '../../../core/services/platform-auth';
import { PlatformSessionRow } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';
import { ConfirmDialogComponent } from '../shared/confirm-dialog';
import { timeAgo } from '../shared/format';

/** Where the signed-in owner has this panel open. */
@Component({
  selector: 'app-system-sessions',
  standalone: true,
  imports: [CommonModule, ConfirmDialogComponent],
  templateUrl: './sessions.html',
})
export class SessionsComponent implements OnInit, OnDestroy {
  private platformAuth = inject(PlatformAuthService);
  private notifications = inject(NotificationService);
  private request?: Subscription;

  sessions = signal<PlatformSessionRow[] | null>(null);
  isLoading = signal(true);
  loadError = signal<string | null>(null);

  closing = signal<PlatformSessionRow | null>(null);
  isClosing = signal(false);
  closeError = signal<string | null>(null);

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
    this.request = this.platformAuth.getSessions().subscribe({
      next: sessions => {
        this.sessions.set(sessions);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load your sessions.'));
      }
    });
  }

  askClose(session: PlatformSessionRow): void {
    this.closeError.set(null);
    this.closing.set(session);
  }

  close(session: PlatformSessionRow): void {
    if (this.isClosing()) return;
    this.isClosing.set(true);
    this.closeError.set(null);
    this.platformAuth.revokeSession(session.id).subscribe({
      next: () => {
        this.isClosing.set(false);
        this.closing.set(null);
        this.notifications.success('Session closed');
        this.load();
      },
      error: async err => {
        this.isClosing.set(false);
        this.closeError.set(await apiErrorMessage(err, 'The session could not be closed. Please try again.'));
      }
    });
  }
}
