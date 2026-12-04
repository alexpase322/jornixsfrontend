import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { PlatformService } from '../../../core/services/platform';
import { DataCheck, Severity } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { StatusBadgeComponent } from '../shared/status-badge';

const SEVERITIES: Severity[] = ['danger', 'warning', 'info'];

/** What should not be in the data, and where. Nothing is changed here. */
@Component({
  selector: 'app-system-checks',
  standalone: true,
  imports: [CommonModule, RouterLink, StatusBadgeComponent],
  templateUrl: './data-checks.html',
})
export class DataChecksComponent implements OnInit, OnDestroy {
  private platform = inject(PlatformService);
  private request?: Subscription;

  checks = signal<DataCheck[] | null>(null);
  isLoading = signal(true);
  loadError = signal<string | null>(null);

  /** The ones that found something, the most serious first. */
  found = computed(() => (this.checks() ?? []).filter(check => check.count > 0)
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity)));
  clean = computed(() => (this.checks() ?? []).filter(check => check.count === 0));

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
    this.request = this.platform.getDataChecks().subscribe({
      next: checks => {
        this.checks.set(checks);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.loadError.set(await apiErrorMessage(err, 'The data could not be checked.'));
      }
    });
  }
}
