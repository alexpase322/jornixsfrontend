import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { PlatformService } from '../../../core/services/platform';
import { AuditRow, AuditSource, Paged } from '../../../core/models/platform.models';
import { DatePickerDirective } from '../../../shared/directives/date-picker';
import { apiErrorMessage } from '../../../shared/utils/download';
import { AuditTableComponent } from '../shared/audit-table';
import { CompanyFilterComponent } from '../shared/company-filter';
import { dateParam, idParam, isBackwards } from '../shared/filters';
import { PagerComponent } from '../shared/pager';

const PAGE_SIZE = 50;

/** Everything that was done, in this panel or inside the companies. */
@Component({
  selector: 'app-platform-audit',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, DatePickerDirective, AuditTableComponent, CompanyFilterComponent, PagerComponent],
  templateUrl: './audit.html',
})
export class PlatformAuditComponent implements OnInit, OnDestroy {
  private platform = inject(PlatformService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private fb = inject(FormBuilder);
  private changes?: Subscription;
  private request?: Subscription;

  filters = this.fb.nonNullable.group({
    source: ['PLATFORM' as AuditSource],
    companyId: this.fb.control<number | null>(null),
    from: [''],
    to: [''],
  });

  result = signal<Paged<AuditRow> | null>(null);
  isLoading = signal(false);
  loadError = signal<string | null>(null);
  /** The page last asked for, which is not the one shown when it failed. */
  asked = 0;

  readonly sources: { value: AuditSource; label: string }[] = [
    { value: 'PLATFORM', label: 'From this panel' },
    { value: 'COMPANY', label: 'In the companies' },
  ];

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    this.filters.setValue({
      source: params.get('source') === 'COMPANY' ? 'COMPANY' : 'PLATFORM',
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
    const { companyId, from, to } = this.filters.getRawValue();
    return companyId !== null || !!from || !!to;
  }

  clear(): void {
    this.filters.patchValue({ companyId: null, from: '', to: '' });
  }

  load(page = 0): void {
    this.request?.unsubscribe();
    this.isLoading.set(false);
    if (this.backwards) return;
    this.asked = page;
    this.isLoading.set(true);
    this.loadError.set(null);
    this.request = this.platform.getAudit({ ...this.filters.getRawValue(), page, size: PAGE_SIZE }).subscribe({
      next: result => {
        this.result.set(result);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the audit log.'));
      }
    });
  }

  /** So the list is the same when coming back from a company. */
  private keepInAddress(): void {
    const { source, companyId, from, to } = this.filters.getRawValue();
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { source: source === 'PLATFORM' ? null : source, companyId, from: from || null, to: to || null },
      replaceUrl: true,
    });
  }
}
