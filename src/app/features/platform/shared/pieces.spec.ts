import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { AuditRow, PaymentRow } from '../../../core/models/platform.models';
import { DatePickerDirective } from '../../../shared/directives/date-picker';
import { aCompany } from '../testing/fixtures';
import { AuditTableComponent } from './audit-table';
import { CompanyBadgesComponent } from './company-badges';
import { ConfirmDialogComponent } from './confirm-dialog';
import { addDays, companyToday } from './format';
import { MonthBarsComponent } from './month-bars';
import { PaymentsTableComponent } from './payments-table';

@Component({
  standalone: true,
  imports: [ConfirmDialogComponent, DatePickerDirective, ReactiveFormsModule],
  template: `
    <button type="button" id="opener" (click)="isOpen = true">Open</button>
    @if (isOpen) {
      <app-confirm-dialog [askReason]="askReason" (closed)="isOpen = false">
        <div>
          @switch (field) {
            @case ('name') { <input id="field" type="text"> }
            @case ('date') { <input id="field" appDatePicker [formControl]="date" type="text"> }
          }
        </div>
      </app-confirm-dialog>
    }
  `,
})
class FocusHost {
  isOpen = false;
  askReason = true;
  field: 'name' | 'date' | null = null;
  date = new FormControl('');
}

describe('ConfirmDialogComponent, focus', () => {
  function open(changes: Partial<FocusHost> = {}) {
    const fixture = TestBed.createComponent(FocusHost);
    const root: HTMLElement = fixture.nativeElement;
    Object.assign(fixture.componentInstance, changes);
    fixture.detectChanges();
    const opener = root.querySelector<HTMLButtonElement>('#opener')!;
    opener.focus();
    opener.click();
    fixture.detectChanges();
    const key = (name: string, shiftKey = false) => {
      const event = new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true });
      document.activeElement!.dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };
    return { fixture, root, opener, key };
  }

  it('goes to the first field, and back to where it was', () => {
    const { root, opener, key } = open({ field: 'name' });
    expect(document.activeElement).toBe(root.querySelector('#field'));
    key('Escape');
    expect(root.querySelector('app-confirm-dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('goes to the button that confirms when nothing is asked', () => {
    const { root } = open({ askReason: false });
    expect(document.activeElement).toBe(root.querySelector('button[type=submit]'));
  });

  it('stays inside with Tab', () => {
    const { root, key } = open({ askReason: false });
    const closeButton = root.querySelector<HTMLElement>('[aria-label=Close]');
    expect(key('Tab').defaultPrevented).toBeTrue();
    expect(document.activeElement).toBe(closeButton);
    expect(key('Tab').defaultPrevented).toBeFalse();
    key('Tab', true);
    expect(document.activeElement).toBe(root.querySelector('button[type=submit]'));
  });

  it('does not open the calendar of a date field', () => {
    const { root, key } = open({ field: 'date' });
    expect(document.activeElement).toBe(root.querySelector('[role=dialog]'));
    expect(document.querySelector('.flatpickr-calendar.open')).toBeNull();
    expect(root.textContent).not.toContain('Write the reason.');
    expect(key('Tab', true).defaultPrevented).toBeTrue();
    expect(root.querySelector('[role=dialog]')!.contains(document.activeElement)).toBeTrue();
  });

  it('closes an open calendar before the dialog', () => {
    const { root, key } = open({ field: 'date' });
    root.querySelector<HTMLElement>('#field')!.click();
    expect(document.querySelector('.flatpickr-calendar.open')).not.toBeNull();
    key('Escape');
    expect(document.querySelector('.flatpickr-calendar.open')).toBeNull();
    expect(root.querySelector('app-confirm-dialog')).not.toBeNull();
    key('Escape');
    expect(root.querySelector('app-confirm-dialog')).toBeNull();
  });
});

describe('MonthBarsComponent', () => {
  function open(values: number[]) {
    const fixture = TestBed.createComponent(MonthBarsComponent);
    fixture.componentRef.setInput('title', 'Payments');
    fixture.componentRef.setInput('data', values.map((value, i) => ({ month: `2026-${String(i + 1).padStart(2, '0')}`, value })));
    fixture.componentRef.setInput('format', (value: number) => `$${value}`);
    fixture.detectChanges();
    return { bars: fixture.componentInstance, root: fixture.nativeElement as HTMLElement };
  }

  it('compares with the highest month', () => {
    const { bars } = open([0, 50, 100, 1]);
    expect([0, 50, 100, 1].map(value => bars.height(value))).toEqual([0, 50, 100, 2]);
    expect([0, 50, 100].map(value => bars.labelled(value))).toEqual([false, false, true]);
  });

  it('has nothing to draw without figures', () => {
    const { bars, root } = open([0, 0]);
    expect(bars.height(0)).toBe(0);
    expect(bars.labelled(0)).toBeFalse();
    expect(root.querySelectorAll('tbody tr').length).toBe(2);
  });

  it('can be read as a table, and the drawing is hidden from screen readers', () => {
    const { root } = open([10, 20]);
    expect(Array.from(root.querySelectorAll('tbody tr')).map(row => row.textContent!.trim())).toEqual(['Jan 2026$10', 'Feb 2026$20']);
    expect(root.querySelector('[aria-hidden=true]')!.textContent).toContain('$20');
    expect(root.querySelector('caption')!.textContent).toBe('Payments');
  });
});

describe('tables of the panel', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  const payment: PaymentRow = {
    id: 1, date: '2026-12-01T12:00:00', amount: 49, currency: 'usd', status: 'failed', customerEmail: 'ana@acme.test',
    invoiceId: 'in_1', companyId: 7, companyName: 'Acme LLC'
  };
  const action: AuditRow = {
    id: 1, at: '2026-12-01T12:00:00', actor: null, action: 'COMPANY_SUSPENDED', companyId: 7, companyName: 'Acme LLC',
    target: 'Acme LLC', reason: '<b>Did not pay</b>', details: null
  };

  it('payments', () => {
    const fixture = TestBed.createComponent(PaymentsTableComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('No payments recorded.');
    fixture.componentRef.setInput('rows', [payment, { ...payment, id: 2, companyId: null, companyName: null }]);
    fixture.componentRef.setInput('showCompany', true);
    fixture.detectChanges();
    expect(root.textContent).toContain('$49.00');
    expect(root.textContent).toContain('Failed');
    expect(root.textContent).toContain('Unknown');
    expect(root.querySelectorAll('a').length).toBe(1);
    expect(root.querySelector('a')!.getAttribute('href')).toBe('/platform/companies/7');
  });

  it('actions, with what people wrote as plain text', () => {
    const fixture = TestBed.createComponent(AuditTableComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('Nothing has been recorded.');
    fixture.componentRef.setInput('rows', [action]);
    fixture.detectChanges();
    expect(root.textContent).toContain('Company suspended');
    expect(root.textContent).toContain('System');
    expect(root.textContent).toContain('<b>Did not pay</b>');
    expect(root.querySelector('b')).toBeNull();
    expect(root.querySelector('a')).toBeNull();
  });

  it('badges of a company', () => {
    const fixture = TestBed.createComponent(CompanyBadgesComponent);
    fixture.componentRef.setInput('company', aCompany());
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent!.trim()).toBe('Active');
    const until = addDays(companyToday('America/New_York'), 5);
    fixture.componentRef.setInput('company', aCompany({ suspendedAt: '2026-12-01T12:00:00', subscriptionStatus: null, freeAccessUntil: until }));
    fixture.detectChanges();
    expect(root.textContent).toContain('Suspended');
    expect(root.textContent).toContain('No subscription');
    expect(root.textContent).toContain('Free until');
  });
});
