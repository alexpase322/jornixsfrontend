import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { PlatformService } from '../../../core/services/platform';
import { Paged, PlatformUser, UserRoleFilter, UserStatusFilter } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';
import { formatUtcDate, timeAgo } from './format';
import { PagerComponent } from './pager';
import { StatusBadgeComponent } from './status-badge';
import { USER_ACTION_LABELS, UserActionComponent, UserActionKind, userActions } from './user-action';

const PAGE_SIZE = 25;
const WORKER_TYPES: Record<string, string> = { CONTRACTOR_1099: '1099 worker', EMPLOYEE_W2: 'W-2 employee' };

/** People of one company, or of all of them: search, and what can be done with each one. */
@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, PagerComponent, StatusBadgeComponent, UserActionComponent],
  templateUrl: './user-list.html',
})
export class UserListComponent implements OnInit, OnDestroy {
  private platform = inject(PlatformService);
  private fb = inject(FormBuilder);
  private request?: Subscription;

  /** null: all companies. */
  @Input() companyId: number | null = null;

  /** A user was changed. */
  @Output() changed = new EventEmitter<void>();

  filters = this.fb.nonNullable.group({
    q: [''],
    role: ['ALL' as UserRoleFilter],
    status: ['ALL' as UserStatusFilter],
  });

  result = signal<Paged<PlatformUser> | null>(null);
  isLoading = signal(false);
  loadError = signal<string | null>(null);
  /** The user whose actions are shown. */
  openId = signal<number | null>(null);
  action = signal<{ kind: UserActionKind; user: PlatformUser } | null>(null);

  readonly actionLabels = USER_ACTION_LABELS;
  readonly actionsOf = userActions;
  readonly formatDate = formatUtcDate;
  readonly formatDateTime = formatUtcDateTime;
  readonly timeAgo = timeAgo;

  ngOnInit(): void {
    this.search();
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  /** For the cells that take the whole row. */
  get columns(): number {
    return this.companyId === null ? 6 : 5;
  }

  search(page = 0): void {
    const { q, role, status } = this.filters.getRawValue();
    // An earlier answer that arrives late is not shown
    this.request?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set(null);
    this.request = this.platform.searchUsers({ q: q.trim(), companyId: this.companyId, role, status, page, size: PAGE_SIZE }).subscribe({
      next: result => {
        // The last user of the last page may have left the list
        if (!result.items.length && page > 0) {
          this.search(page - 1);
          return;
        }
        this.isLoading.set(false);
        this.result.set(result);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the users.'));
      }
    });
  }

  toggle(user: PlatformUser): void {
    this.openId.update(id => id === user.id ? null : user.id);
  }

  afterAction(): void {
    this.action.set(null);
    this.search(this.result()?.page ?? 0);
    this.changed.emit();
  }

  roleLabel(user: PlatformUser): string {
    if (user.role === 'ADMIN') {
      return 'Administrator';
    }
    return (user.workerType && WORKER_TYPES[user.workerType]) || 'Worker';
  }
}
