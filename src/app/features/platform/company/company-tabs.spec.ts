import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { AuditRow } from '../../../core/models/platform.models';
import { NotificationService } from '../../../core/services/notification';
import { aDetail } from '../testing/fixtures';
import { CompanyActivityComponent } from './company-activity';
import { CompanyNotesComponent } from './company-notes';

describe('tabs of a company', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<unknown>;

  const root = (): HTMLElement => fixture.nativeElement;
  const text = () => root().textContent!;

  function call(method: string, path: string): TestRequest {
    return http.expectOne(req => req.method === method && req.url === `${environment.apiUrl}/platform/${path}`);
  }

  async function settle(): Promise<void> {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  function button(label: string, within: ParentNode = root()): HTMLButtonElement {
    return Array.from(within.querySelectorAll('button')).find(found => found.textContent!.trim() === label)!;
  }

  function click(label: string, within: ParentNode = root()): void {
    button(label, within).click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    const notifications = jasmine.createSpyObj('NotificationService', ['success', 'error']);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: NotificationService, useValue: notifications }]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('activity', () => {
    const row = (id: number, action: string): AuditRow => ({
      id, at: '2026-12-01T12:00:00', actor: 'owner@example.test', action, companyId: 7, companyName: 'Acme LLC', target: null, reason: 'Because', details: null
    });

    function open(): void {
      fixture = TestBed.createComponent(CompanyActivityComponent);
      fixture.componentRef.setInput('detail', aDetail({ payrollRuns: 14 }, {
        payrollRuns: [{ id: 1, periodStart: '2026-11-16', periodEnd: '2026-11-22', payDate: '2026-11-28', employees: 4, grossPay: 4000, netPay: 3210.5 }]
      }));
      fixture.detectChanges();
    }

    it('shows what was done from the panel, and inside the company', () => {
      open();
      const panel = call('GET', 'audit');
      expect(panel.request.params.get('source')).toBe('PLATFORM');
      expect(panel.request.params.get('companyId')).toBe('7');
      panel.flush({ items: [row(1, 'FREE_ACCESS_SET')], page: 0, size: 20, total: 1 });
      fixture.detectChanges();
      expect(text()).toContain('Free access set');
      root().querySelectorAll('input[type=radio]')[1].dispatchEvent(new Event('change'));
      fixture.detectChanges();
      expect(text()).not.toContain('Free access set');
      const company = call('GET', 'audit');
      expect(company.request.params.get('source')).toBe('COMPANY');
      expect(company.request.params.get('companyId')).toBe('7');
      company.flush({ items: [], page: 0, size: 20, total: 0 });
      fixture.detectChanges();
      expect(text()).toContain('Nothing has been recorded here.');
    });

    it('does not show the answer of the other list when it arrives late', () => {
      open();
      const panel = call('GET', 'audit');
      (fixture.componentInstance as CompanyActivityComponent).show('COMPANY');
      expect(panel.cancelled).toBeTrue();
      call('GET', 'audit').flush({ items: [row(2, 'WORKER_EDITED')], page: 0, size: 20, total: 1 });
      fixture.detectChanges();
      expect(text()).toContain('Worker edited');
    });

    it('moves between pages, and can try again', async () => {
      open();
      call('GET', 'audit').flush({ items: [row(1, 'A')], page: 0, size: 20, total: 21 });
      fixture.detectChanges();
      click('Next');
      const next = call('GET', 'audit');
      expect(next.request.params.get('page')).toBe('1');
      next.flush({ message: 'Try later.' }, { status: 500, statusText: 'x' });
      await settle();
      expect(text()).toContain('Try later.');
      click('Try again');
      call('GET', 'audit').flush({ items: [row(1, 'A')], page: 0, size: 20, total: 21 });
      fixture.detectChanges();
      expect(root().querySelector('[role=alert]')).toBeNull();
    });

    it('is read again with the company', () => {
      open();
      call('GET', 'audit').flush({ items: [], page: 0, size: 20, total: 0 });
      fixture.componentRef.setInput('detail', aDetail());
      fixture.detectChanges();
      call('GET', 'audit');
      expect(text()).toContain('No W-2 payroll has been finalized.');
    });

    it('shows the payrolls', () => {
      open();
      call('GET', 'audit');
      expect(text()).toContain('Last 1 of 14');
      expect(text()).toContain('11/16/2026 - 11/22/2026');
      expect(text()).toContain('$3,210.50');
    });
  });

  describe('notes', () => {
    let changed: number;

    function open(): void {
      changed = 0;
      const created = TestBed.createComponent(CompanyNotesComponent);
      fixture = created;
      created.componentRef.setInput('companyId', 7);
      created.componentRef.setInput('notes', [{ id: 4, at: '2026-12-01T12:00:00', adminEmail: 'owner@example.test', text: '<img src=x onerror=alert(1)>' }]);
      created.componentInstance.changed.subscribe(() => changed++);
      fixture.detectChanges();
    }

    function write(value: string): void {
      const box = root().querySelector('textarea')!;
      box.value = value;
      box.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }

    it('shows them as plain text', () => {
      open();
      expect(text()).toContain('<img src=x onerror=alert(1)>');
      expect(root().querySelector('img')).toBeNull();
    });

    it('saves one of 1 to 2000 characters', () => {
      open();
      for (const [value, enabled] of [['', false], ['   ', false], ['x', true], ['x'.repeat(2000), true], ['x'.repeat(2001), false]] as const) {
        write(value);
        expect(button('Save note').disabled).withContext(`${value.length}`).toBe(!enabled);
      }
      write('  Called  ');
      click('Save note');
      const request = call('POST', 'companies/7/notes');
      expect(request.request.body).toEqual({ text: 'Called' });
      request.flush(null);
      fixture.detectChanges();
      expect(changed).toBe(1);
      expect(root().querySelector('textarea')!.value).toBe('');
    });

    it('keeps what was written when it cannot be saved', async () => {
      open();
      write('Called');
      click('Save note');
      call('POST', 'companies/7/notes').flush({ message: 'Try later.' }, { status: 500, statusText: 'x' });
      await settle();
      expect(text()).toContain('Try later.');
      expect(root().querySelector('textarea')!.value).toBe('Called');
      expect(changed).toBe(0);
    });

    it('deletes one after asking', async () => {
      open();
      click('Delete');
      const dialog = root().querySelector('app-confirm-dialog')!;
      expect(dialog.textContent).toContain('cannot be recovered');
      click('Delete note', dialog);
      call('DELETE', 'notes/4').flush({ message: 'Try later.' }, { status: 500, statusText: 'x' });
      await settle();
      expect(dialog.querySelector('[role=alert]')!.textContent).toContain('Try later.');
      click('Delete note', dialog);
      call('DELETE', 'notes/4').flush(null);
      fixture.detectChanges();
      expect(root().querySelector('app-confirm-dialog')).toBeNull();
      expect(changed).toBe(1);
    });
  });
});
