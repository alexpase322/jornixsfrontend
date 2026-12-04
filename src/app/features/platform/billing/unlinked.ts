import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { PlatformService } from '../../../core/services/platform';
import { UnlinkedSubscriptions } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { formatUtcDate } from '../shared/format';
import { StatusBadgeComponent } from '../shared/status-badge';
import { InvitationAction, InvitationActionComponent } from './invitation-action';

/** Live Stripe subscriptions that belong to no company and to no invitation. */
@Component({
  selector: 'app-billing-unlinked',
  standalone: true,
  imports: [CommonModule, StatusBadgeComponent, InvitationActionComponent],
  templateUrl: './unlinked.html',
})
export class UnlinkedComponent implements OnInit, OnDestroy {
  private platform = inject(PlatformService);
  private request?: Subscription;

  result = signal<UnlinkedSubscriptions | null>(null);
  isLoading = signal(true);
  loadError = signal<string | null>(null);
  action = signal<InvitationAction | null>(null);

  readonly formatDate = formatUtcDate;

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
    this.request = this.platform.getUnlinkedSubscriptions().subscribe({
      next: result => {
        this.result.set(result);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the subscriptions.'));
      }
    });
  }

  afterAction(): void {
    this.action.set(null);
    this.load();
  }
}
