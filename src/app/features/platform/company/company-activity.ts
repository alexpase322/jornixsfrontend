import { Component, Input, OnChanges, OnDestroy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { PlatformService } from '../../../core/services/platform';
import { AuditRow, AuditSource, Paged, PlatformCompanyDetail } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { AuditTableComponent } from '../shared/audit-table';
import { money } from '../shared/format';
import { PagerComponent } from '../shared/pager';

const PAGE_SIZE = 20;

/** What was done about the company from this panel and inside it, and its payrolls. */
@Component({
  selector: 'app-company-activity',
  standalone: true,
  imports: [CommonModule, AuditTableComponent, PagerComponent],
  templateUrl: './company-activity.html',
})
export class CompanyActivityComponent implements OnChanges, OnDestroy {
  private platform = inject(PlatformService);
  private request?: Subscription;

  /** When the company is read again, so is the list. */
  @Input({ required: true }) detail!: PlatformCompanyDetail;

  source = signal<AuditSource>('PLATFORM');
  result = signal<Paged<AuditRow> | null>(null);
  isLoading = signal(false);
  loadError = signal<string | null>(null);

  readonly sources: { value: AuditSource; label: string }[] = [
    { value: 'PLATFORM', label: 'From this panel' },
    { value: 'COMPANY', label: 'In the company' },
  ];
  readonly money = money;

  ngOnChanges(): void {
    this.load(this.result()?.page ?? 0);
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  show(source: AuditSource): void {
    this.source.set(source);
    this.result.set(null);
    this.load();
  }

  load(page = 0): void {
    this.request?.unsubscribe();
    this.isLoading.set(true);
    this.loadError.set(null);
    this.request = this.platform.getAudit({ source: this.source(), companyId: this.detail.company.id, page, size: PAGE_SIZE }).subscribe({
      next: result => {
        this.result.set(result);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'Could not load the activity.'));
      }
    });
  }
}
