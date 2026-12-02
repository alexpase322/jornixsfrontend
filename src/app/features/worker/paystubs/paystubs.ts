import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PayrollService } from '../../../core/services/payroll';
import { NotificationService } from '../../../core/services/notification';
import { PayStub } from '../../../core/models/payroll.models';
import { apiErrorMessage, saveBlob } from '../../../shared/utils/download';

/** A W-2 employee's own pay stubs. */
@Component({
  selector: 'app-worker-paystubs',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './paystubs.html',
})
export class WorkerPayStubsComponent implements OnInit {
  private payrollService = inject(PayrollService);
  private notifications = inject(NotificationService);

  stubs = signal<PayStub[]>([]);
  isLoading = signal(true);

  ngOnInit(): void {
    this.payrollService.getMyPayStubs().subscribe({
      next: stubs => {
        this.stubs.set(stubs);
        this.isLoading.set(false);
      },
      error: async err => {
        this.notifications.error(await apiErrorMessage(err, 'Could not load your pay stubs.'));
        this.isLoading.set(false);
      },
    });
  }

  download(stub: PayStub): void {
    this.payrollService.downloadMyPayStub(stub.id!).subscribe({
      next: blob => saveBlob(blob, `pay-stub-${stub.payDate}.pdf`),
      error: async err => this.notifications.error(await apiErrorMessage(err, 'Could not download the pay stub.')),
    });
  }
}
