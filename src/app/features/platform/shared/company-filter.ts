import { Component, Input, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { PlatformService } from '../../../core/services/platform';

interface Option {
  id: number;
  name: string;
}

/** Chooses one company, or all of them. */
@Component({
  selector: 'app-company-filter',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  template: `
    <label for="filter-company" class="ui-label">Company</label>
    <select id="filter-company" class="form-input" [formControl]="control">
      <option [ngValue]="null">All</option>
      @for (company of options(); track company.id) {
        <option [ngValue]="company.id">{{ company.name }}</option>
      }
    </select>
    <p *ngIf="failed()" class="ui-field-error" role="alert">The companies could not be loaded.</p>
  `,
  styles: [':host { display: block; }'],
})
export class CompanyFilterComponent implements OnInit, OnDestroy {
  private platform = inject(PlatformService);
  private request?: Subscription;
  private companies = signal<Option[]>([]);
  /** The one chosen when the page opened: it can be chosen also when it is not in the list. */
  private first = signal<number | null>(null);

  @Input({ required: true }) control!: FormControl<number | null>;

  failed = signal(false);
  options = computed<Option[]>(() => {
    const companies = this.companies();
    const first = this.first();
    return first === null || companies.some(company => company.id === first)
      ? companies
      : [...companies, { id: first, name: `Company #${first}` }];
  });

  ngOnInit(): void {
    this.first.set(this.control.value);
    this.request = this.platform.getCompanies().subscribe({
      next: companies => this.companies.set(companies
        .map(({ id, name }) => ({ id, name }))
        .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id)),
      error: () => this.failed.set(true)
    });
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }
}
