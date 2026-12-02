import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { PayrollService } from '../../../core/services/payroll';
import { NotificationService } from '../../../core/services/notification';
import { Form940, Form941, W2, W2Report } from '../../../core/models/payroll.models';
import { apiErrorMessage, saveBlob } from '../../../shared/utils/download';
import { PayrollTabsComponent } from './payroll-tabs';

/** First tax year Jornixs has W-2 payroll data and IRS forms for. */
const FIRST_YEAR = 2026;

/** Federal payroll forms filled in from finalized payrolls: 941, 940 and W-2 / W-3. */
@Component({
  selector: 'app-payroll-forms',
  standalone: true,
  imports: [CommonModule, FormsModule, PayrollTabsComponent],
  templateUrl: './payroll-forms.html',
})
export class PayrollFormsComponent {
  private payrollService = inject(PayrollService);
  private notifications = inject(NotificationService);

  readonly years = yearsFrom(FIRST_YEAR, new Date().getFullYear());
  readonly quarters = [
    { value: 1, label: 'Q1: January – March' },
    { value: 2, label: 'Q2: April – June' },
    { value: 3, label: 'Q3: July – September' },
    { value: 4, label: 'Q4: October – December' },
  ];

  // Form 941
  year941 = new Date().getFullYear();
  quarter941 = Math.floor(new Date().getMonth() / 3) + 1;
  deposits941: number | null = null;
  form941 = signal<Form941 | null>(null);

  // Form 940
  year940 = new Date().getFullYear();
  deposits940: number | null = null;
  form940 = signal<Form940 | null>(null);

  // Forms W-2 / W-3
  yearW2 = new Date().getFullYear();
  w2Report = signal<W2Report | null>(null);

  // Name of the action in progress, to disable its button
  busy = signal<string | null>(null);

  calculate941(): void {
    this.run('941', this.payrollService.getForm941(this.year941, this.quarter941, this.deposits941),
      data => this.form941.set(data), 'Could not calculate Form 941.');
  }

  download941(): void {
    this.download('941-pdf', this.payrollService.downloadForm941(this.year941, this.quarter941, this.deposits941),
      `form-941-${this.year941}-Q${this.quarter941}.pdf`);
  }

  calculate940(): void {
    this.run('940', this.payrollService.getForm940(this.year940, this.deposits940),
      data => this.form940.set(data), 'Could not calculate Form 940.');
  }

  download940(): void {
    this.download('940-pdf', this.payrollService.downloadForm940(this.year940, this.deposits940), `form-940-${this.year940}.pdf`);
  }

  calculateW2(): void {
    this.run('w2', this.payrollService.getW2Report(this.yearW2),
      data => this.w2Report.set(data), 'Could not calculate the W-2s.');
  }

  downloadAllW2(): void {
    this.download('w2-all', this.payrollService.downloadW2(this.yearW2, null), `forms-w2-${this.yearW2}.pdf`);
  }

  downloadW2(w2: W2): void {
    this.download('w2-' + w2.workerId, this.payrollService.downloadW2(this.yearW2, w2.workerId),
      `form-w2-${this.yearW2}-${w2.employeeName.replace(/\s+/g, '_')}.pdf`);
  }

  downloadW3(): void {
    this.download('w3', this.payrollService.downloadW3Totals(this.yearW2), `w3-totals-${this.yearW2}.pdf`);
  }

  private run<T>(name: string, request: Observable<T>, onData: (data: T) => void, fallback: string): void {
    this.busy.set(name);
    request.subscribe({
      next: data => {
        onData(data);
        this.busy.set(null);
      },
      error: async err => {
        this.notifications.error(await apiErrorMessage(err, fallback));
        this.busy.set(null);
      },
    });
  }

  private download(name: string, request: Observable<Blob>, fileName: string): void {
    this.run(name, request, blob => saveBlob(blob, fileName), 'Could not create the PDF.');
  }
}

function yearsFrom(first: number, current: number): number[] {
  const years: number[] = [];
  for (let year = Math.max(first, current); year >= first; year--) {
    years.push(year);
  }
  return years;
}
