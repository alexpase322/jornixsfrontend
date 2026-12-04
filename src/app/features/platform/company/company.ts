import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { PlatformService } from '../../../core/services/platform';
import { NotificationService } from '../../../core/services/notification';
import { PlatformCompanyDetail } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { CompanyBadgesComponent } from '../shared/company-badges';
import { UserListComponent } from '../shared/user-list';
import { CompanyActionComponent, CompanyActionKind } from './company-action';
import { CompanyActivityComponent } from './company-activity';
import { CompanyNotesComponent } from './company-notes';
import { CompanySubscriptionComponent } from './company-subscription';
import { CompanySummaryComponent } from './company-summary';

const TABS = [
  { id: 'summary', label: 'Summary' },
  { id: 'subscription', label: 'Subscription' },
  { id: 'people', label: 'People' },
  { id: 'activity', label: 'Activity' },
  { id: 'notes', label: 'Notes' },
] as const;

type Tab = (typeof TABS)[number]['id'];

/** One company: all that is known about it, and everything that can be done with it. */
@Component({
  selector: 'app-platform-company',
  standalone: true,
  imports: [
    CommonModule, RouterLink, CompanyBadgesComponent, CompanyActionComponent, CompanySummaryComponent,
    CompanySubscriptionComponent, UserListComponent, CompanyActivityComponent, CompanyNotesComponent
  ],
  templateUrl: './company.html',
})
export class PlatformCompanyComponent implements OnInit {
  private platform = inject(PlatformService);
  private notifications = inject(NotificationService);
  private route = inject(ActivatedRoute);
  private request?: Subscription;
  private id = NaN;

  detail = signal<PlatformCompanyDetail | null>(null);
  isLoading = signal(true);
  loadError = signal<string | null>(null);
  notFound = signal(false);
  tab = signal<Tab>('summary');
  action = signal<CompanyActionKind | null>(null);

  readonly tabs = TABS;

  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      this.tab.set(TABS.find(tab => tab.id === params.get('tab'))?.id ?? 'summary');
    });
    this.route.paramMap.subscribe(params => {
      this.id = Number(params.get('id'));
      this.detail.set(null);
      this.action.set(null);
      this.load();
    });
  }

  /** What is shown stays while it is read again. */
  load(): void {
    this.request?.unsubscribe();
    this.loadError.set(null);
    this.notFound.set(!Number.isInteger(this.id) || this.id <= 0);
    if (this.notFound()) {
      this.isLoading.set(false);
      return;
    }
    this.isLoading.set(true);
    this.request = this.platform.getCompany(this.id).subscribe({
      next: detail => {
        this.detail.set(detail);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        if (err?.status === 404) {
          this.detail.set(null);
          this.notFound.set(true);
          return;
        }
        const message = await apiErrorMessage(err, 'Could not load the company.');
        if (this.detail()) {
          this.notifications.error(message);
        } else {
          this.loadError.set(message);
        }
      }
    });
  }

  afterAction(): void {
    this.action.set(null);
    this.load();
  }
}
