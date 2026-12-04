import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { PlatformService } from '../../../core/services/platform';
import { PaymentPage } from '../../../core/models/platform.models';
import { DatePickerDirective } from '../../../shared/directives/date-picker';
import { apiErrorMessage } from '../../../shared/utils/download';
import { CompanyFilterComponent } from '../shared/company-filter';
import { dateParam, idParam, isBackwards } from '../shared/filters';
import { money } from '../shared/format';
import { PagerComponent } from '../shared/pager';
import { PaymentsTableComponent } from '../shared/payments-table';
import { StatTileComponent } from '../shared/stat-tile';
import { statusLabel } from '../shared/status-badge';

const PAGE_SIZE = 25;
const STATUSES = ['succeeded', 'failed', 'trial_started'];

/** Every payment Jornixs recorded, and what they add up to. */
@Component({
  selector: 'app-billing-payments',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DatePickerDirective, CompanyFilterComponent, PagerComponent, PaymentsTableComponent, StatTileComponent],
  templateUrl: './payments.html',
})
export class PaymentsComponent implements OnInit, OnDestroy {
  private platform = inject(PlatformService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);
  private changes?: Subscription;
  private request?: Subscription;

  filters = this.fb.nonNullable.group({
    status: [''],
    companyId: this.fb.control<number | null>(null),
    from: [''],
    to: [''],
  });

  result = signal<PaymentPage | null>(null);
  isLoading = signal(false);
  loadError = signal<string | null>(null);
  /** The page last asked for, which is not the one shown when it failed. */
  asked = 0;

  readonly statuses = STATUSES;
  readonly label = statusLabel;
  readonly money = money;

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const status = params.get('status') ?? '';
    this.filters.setValue({
      status: STATUSES.includes(status) ? status : '',
      companyId: idParam(params.get('companyId')),
      from: dateParam(params.get('from')),
      to: dateParam(params.get('to')),
    });
    this.changes = this.filters.valueChanges.subscribe(() => {
      this.keepInAddress();
      this.load();
    });
    this.load();
  }

  ngOnDestroy(): void {
    this.changes?.unsubscribe();
    this.request?.unsubscribe();
  }

  get backwards(): boolean {
    const { from, to } = this.filters.getRawValue();
    return isBackwards(from, to);
  }

  get filtered(): boolean {
    const { status, companyId, from, to } = this.filters.getRawValue();
    return !!status || companyId !== null || !!from || !!to;
  }

  clear(): void {
    this.filters.reset();
  }

  load(page = 0): void {
    this.request?.unsubscribe();
    this.isLoading.set(false);
    if (this.backwards) return;
    this.asked = page;
    this.isLoading.set(true);
    this.loadError.set(null);
    this.request = this.platform.getPayments({ ...this.filters.getRawValue(), page, size: PAGE_SIZE }).subscribe({
      next: result => {
        this.result.set(result);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the payments.'));
      }
    });
  }

  /** So the list is the same when coming back from a company. */
  private keepInAddress(): void {
    const { status, companyId, from, to } = this.filters.getRawValue();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { status: status || null, companyId, from: from || null, to: to || null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
