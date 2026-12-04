import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { NotificationService } from '../../../core/services/notification';
import { PlatformService } from '../../../core/services/platform';
import { Paged, StripeEventRow, StripeEventStatus } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';
import { ConfirmDialogComponent } from '../shared/confirm-dialog';
import { PagerComponent } from '../shared/pager';
import { StatusBadgeComponent, statusLabel } from '../shared/status-badge';

const PAGE_SIZE = 25;
const STATUSES: StripeEventStatus[] = ['PROCESSED', 'IGNORED', 'FAILED'];

/** What Stripe told Jornixs, and what became of it. */
@Component({
  selector: 'app-billing-events',
  standalone: true,
  imports: [CommonModule, RouterLink, ConfirmDialogComponent, PagerComponent, StatusBadgeComponent],
  templateUrl: './stripe-events.html',
})
export class StripeEventsComponent implements OnInit, OnDestroy {
  private platform = inject(PlatformService);
  private notifications = inject(NotificationService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private request?: Subscription;

  status = signal<StripeEventStatus | null>(null);
  result = signal<Paged<StripeEventRow> | null>(null);
  isLoading = signal(false);
  loadError = signal<string | null>(null);

  retrying = signal<StripeEventRow | null>(null);
  isRetrying = signal(false);
  retryError = signal<string | null>(null);

  readonly statuses = STATUSES;
  readonly label = statusLabel;
  readonly formatDateTime = formatUtcDateTime;

  ngOnInit(): void {
    this.status.set(this.statusOf(this.route.snapshot.queryParamMap.get('status')));
    this.load();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  setStatus(value: string): void {
    this.status.set(this.statusOf(value));
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { status: this.status() },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
    this.load();
  }

  load(page = 0): void {
    this.request?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set(null);
    this.request = this.platform.getStripeEvents({ status: this.status(), page, size: PAGE_SIZE }).subscribe({
      next: result => {
        // The last event of the last page may have left the list
        if (!result.items.length && page > 0) {
          this.load(page - 1);
          return;
        }
        this.result.set(result);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the Stripe events.'));
      }
    });
  }

  /** A processed event is never processed again. An ignored one may make sense now. */
  canRetry(event: StripeEventRow): boolean {
    return event.status !== 'PROCESSED';
  }

  askRetry(event: StripeEventRow): void {
    this.retryError.set(null);
    this.retrying.set(event);
  }

  retry(event: StripeEventRow): void {
    if (this.isRetrying()) return;
    this.isRetrying.set(true);
    this.retryError.set(null);
    this.platform.retryStripeEvent(event.id).subscribe({
      next: row => {
        this.isRetrying.set(false);
        this.retrying.set(null);
        this.tell(row);
        this.load(this.result()?.page ?? 0);
      },
      error: async err => {
        this.isRetrying.set(false);
        this.retryError.set(await apiErrorMessage(err, 'It could not be processed. Please try again.'));
      }
    });
  }

  /** The answer to a retry is the event as it is now, which may have failed again. */
  private tell(event: StripeEventRow): void {
    const why = event.error ? `: ${event.error}` : '';
    switch (event.status) {
      case 'PROCESSED':
        this.notifications.success('Event processed');
        break;
      case 'IGNORED':
        this.notifications.info(`The event was ignored${why}`);
        break;
      default:
        this.notifications.error(`The event failed again${why}`);
    }
  }

  private statusOf(value: string | null): StripeEventStatus | null {
    return STATUSES.find(status => status === value) ?? null;
  }
}
