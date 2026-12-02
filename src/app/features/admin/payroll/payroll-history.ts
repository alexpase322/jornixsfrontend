import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PayrollService } from '../../../core/services/payroll';
import { NotificationService } from '../../../core/services/notification';
import { PayrollRun, PayStub } from '../../../core/models/payroll.models';
import { ModalComponent } from '../../../shared/modal/modal';
import { apiErrorMessage, saveBlob } from '../../../shared/utils/download';
import { PayrollTabsComponent } from './payroll-tabs';

/** Finalized payrolls and their pay stubs. */
@Component({
  selector: 'app-payroll-history',
  standalone: true,
  imports: [CommonModule, RouterLink, ModalComponent, PayrollTabsComponent],
  templateUrl: './payroll-history.html',
})
export class PayrollHistoryComponent implements OnInit {
  private payrollService = inject(PayrollService);
  private notifications = inject(NotificationService);

  runs = signal<PayrollRun[]>([]);
  isLoading = signal(true);
  // The run whose pay stubs are shown, loaded on demand
  openRun = signal<PayrollRun | null>(null);
  runToDelete = signal<PayrollRun | null>(null);
  isDeleting = signal(false);

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    this.isLoading.set(true);
    this.payrollService.listRuns().subscribe({
      next: runs => {
        this.runs.set(runs);
        this.isLoading.set(false);
      },
      error: async err => {
        this.notifications.error(await apiErrorMessage(err, 'Could not load the payroll history.'));
        this.isLoading.set(false);
      },
    });
  }

  toggleRun(run: PayrollRun): void {
    if (this.openRun()?.id === run.id) {
      this.openRun.set(null);
      return;
    }
    this.payrollService.getRun(run.id!).subscribe({
      next: detail => this.openRun.set(detail),
      error: async err => this.notifications.error(await apiErrorMessage(err, 'Could not load the pay stubs.')),
    });
  }

  downloadAllStubs(run: PayrollRun): void {
    this.payrollService.downloadRunPayStubs(run.id!).subscribe({
      next: blob => saveBlob(blob, `pay-stubs-${run.payDate}.pdf`),
      error: async err => this.notifications.error(await apiErrorMessage(err, 'Could not download the pay stubs.')),
    });
  }

  downloadStub(stub: PayStub): void {
    this.payrollService.downloadPayStub(stub.id!).subscribe({
      next: blob => saveBlob(blob, `pay-stub-${stub.employeeName.replace(/\s+/g, '_')}-${stub.payDate}.pdf`),
      error: async err => this.notifications.error(await apiErrorMessage(err, 'Could not download the pay stub.')),
    });
  }

  confirmDelete(): void {
    const run = this.runToDelete();
    if (!run) return;
    this.isDeleting.set(true);
    this.payrollService.deleteRun(run.id!).subscribe({
      next: () => {
        this.notifications.success('Payroll deleted.');
        this.runToDelete.set(null);
        this.isDeleting.set(false);
        this.openRun.set(null);
        this.load();
      },
      error: async err => {
        this.notifications.error(await apiErrorMessage(err, 'Could not delete the payroll.'));
        this.runToDelete.set(null);
        this.isDeleting.set(false);
      },
    });
  }
}
