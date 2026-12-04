import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { PlatformService } from '../../../core/services/platform';
import { PlatformInvitation } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';
import { formatUtcDate } from '../shared/format';
import { StatusBadgeComponent } from '../shared/status-badge';
import { InvitationAction, InvitationActionComponent } from './invitation-action';

/** Companies that were invited, because they paid or for free, and have not registered. */
@Component({
  selector: 'app-billing-invitations',
  standalone: true,
  imports: [CommonModule, StatusBadgeComponent, InvitationActionComponent],
  templateUrl: './invitations.html',
})
export class InvitationsComponent implements OnInit, OnDestroy {
  private platform = inject(PlatformService);
  private request?: Subscription;

  invitations = signal<PlatformInvitation[] | null>(null);
  isLoading = signal(true);
  loadError = signal<string | null>(null);
  action = signal<InvitationAction | null>(null);

  readonly formatDate = formatUtcDate;
  readonly formatDateTime = formatUtcDateTime;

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
    this.request = this.platform.getInvitations().subscribe({
      next: invitations => {
        this.invitations.set(invitations);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the invitations.'));
      }
    });
  }

  afterAction(): void {
    this.action.set(null);
    this.load();
  }
}
