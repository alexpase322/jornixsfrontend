import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuditRow, PlatformCompany, PlatformCompanyDetail } from '../../../core/models/platform.models';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';
import { actionLabel } from '../shared/audit-table';
import { formatUtcDate, isOverPlan, money, timeAgo, workersOfLimit } from '../shared/format';
import { StatTileComponent } from '../shared/stat-tile';

/** The company at a glance. */
@Component({
  selector: 'app-company-summary',
  standalone: true,
  imports: [CommonModule, RouterLink, StatTileComponent],
  templateUrl: './company-summary.html',
})
export class CompanySummaryComponent {
  @Input({ required: true }) detail!: PlatformCompanyDetail;

  readonly money = money;
  readonly timeAgo = timeAgo;
  readonly formatDate = formatUtcDate;
  readonly formatDateTime = formatUtcDateTime;
  readonly isOverPlan = isOverPlan;
  readonly workersOfLimit = workersOfLimit;
  readonly label = actionLabel;

  get company(): PlatformCompany {
    return this.detail.company;
  }

  get latest(): AuditRow[] {
    return this.detail.audit.slice(0, 5);
  }

  workersHint(): string {
    const { workersActive, workersInvited } = this.company;
    const text = `${workersActive} active, ${workersInvited} invited`;
    return isOverPlan(this.company) ? `${text}. Over the plan` : text;
  }

  weekHint(): string {
    const { weekPunches, weekWorkers } = this.company;
    return `${weekPunches.toLocaleString('en-US')} punches by ${weekWorkers} ${weekWorkers === 1 ? 'worker' : 'workers'}`;
  }
}
