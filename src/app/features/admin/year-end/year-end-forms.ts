import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { PayrollService } from '../../../core/services/payroll';
import { Nec1099, Nec1099Amount, Nec1099Report, W2, W2Report } from '../../../core/models/payroll.models';
import { apiErrorMessage, saveBlob } from '../../../shared/utils/download';
import { ReportsTabsComponent } from '../reports-tabs';

/** First tax year Jornixs has data for. */
const FIRST_YEAR = 2026;

/** What the administrator typed for one contractor. Empty means "use the proposed amount". */
interface EnteredAmounts {
  compensation: number | null;
  overtime: number | null;
}

/**
 * The statements given to workers after the year ends: Form W-2 for employees and
 * Form 1099-NEC for contractors.
 */
@Component({
  selector: 'app-year-end-forms',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, ReportsTabsComponent],
  templateUrl: './year-end-forms.html',
})
export class YearEndFormsComponent implements OnInit {
  private payrollService = inject(PayrollService);

  readonly years = yearsFrom(FIRST_YEAR, new Date().getFullYear());
  year = this.years[0];

  nec = signal<Nec1099Report | null>(null);
  w2 = signal<W2Report | null>(null);
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);
  /** Name of the download in progress, so its button can show it. */
  busy = signal<string | null>(null);

  /** Amounts by contractor id, starting from what Jornixs proposes. */
  entered: Record<number, EnteredAmounts> = {};

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.nec.set(null);
    this.w2.set(null);

    this.payrollService.nec1099Report(this.year).subscribe({
      next: report => {
        this.entered = {};
        for (const contractor of report.contractors) {
          this.entered[contractor.workerId] = { compensation: contractor.proposedCompensation, overtime: null };
        }
        this.nec.set(report);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.errorMessage.set(await apiErrorMessage(err, 'The year-end figures could not be loaded. Please try again.'));
      }
    });
    this.payrollService.getW2Report(this.year).subscribe({
      next: report => this.w2.set(report),
      error: () => this.w2.set(null)
    });
  }

  /** The amount that will be printed in box 1a for a contractor. */
  compensationOf(contractor: Nec1099): number {
    return Number(this.entered[contractor.workerId]?.compensation ?? 0);
  }

  meetsThreshold(contractor: Nec1099, report: Nec1099Report): boolean {
    return this.compensationOf(contractor) >= report.threshold;
  }

  /** How many contractors reach the threshold with the amounts on screen. */
  reportableCount(report: Nec1099Report): number {
    return report.contractors.filter(contractor => this.meetsThreshold(contractor, report)).length;
  }

  canPrint(contractor: Nec1099): boolean {
    return !!contractor.tinLast4 && this.compensationOf(contractor) > 0;
  }

  private amounts(): Nec1099Amount[] {
    return Object.entries(this.entered).map(([workerId, value]) => ({
      workerId: Number(workerId),
      nonemployeeCompensation: value.compensation === null || value.compensation === undefined ? null : Number(value.compensation),
      overtimeCompensation: value.overtime ? Number(value.overtime) : null,
    }));
  }

  downloadNec(contractor: Nec1099): void {
    this.download('nec-' + contractor.workerId,
      this.payrollService.downloadNec1099({ year: this.year, workerId: contractor.workerId, amounts: this.amounts() }),
      `form-1099-nec-${this.year}-${fileSafe(contractor.recipientName)}.pdf`);
  }

  downloadAllNec(): void {
    this.download('nec-all',
      this.payrollService.downloadNec1099({ year: this.year, workerId: null, amounts: this.amounts() }),
      `forms-1099-nec-${this.year}.pdf`);
  }

  downloadW2(w2: W2): void {
    this.download('w2-' + w2.workerId, this.payrollService.downloadW2(this.year, w2.workerId),
      `form-w2-${this.year}-${fileSafe(w2.employeeName)}.pdf`);
  }

  downloadAllW2(): void {
    this.download('w2-all', this.payrollService.downloadW2(this.year, null), `forms-w2-${this.year}.pdf`);
  }

  private download(name: string, request: Observable<Blob>, fileName: string): void {
    this.busy.set(name);
    this.errorMessage.set(null);
    request.subscribe({
      next: blob => {
        saveBlob(blob, fileName);
        this.busy.set(null);
      },
      error: async err => {
        this.busy.set(null);
        this.errorMessage.set(await apiErrorMessage(err, 'The form could not be prepared. Please try again.'));
      }
    });
  }
}

/** Newest year first. */
function yearsFrom(first: number, current: number): number[] {
  const years: number[] = [];
  for (let year = Math.max(first, current); year >= first; year--) {
    years.push(year);
  }
  return years;
}

function fileSafe(name: string): string {
  return (name || 'worker').trim().replace(/[^A-Za-z0-9]+/g, '_');
}
