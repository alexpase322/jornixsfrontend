import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmDialogComponent } from './confirm-dialog';
import { PagerComponent } from './pager';
import { RecoveryCodesComponent } from './recovery-codes';
import { StatTileComponent } from './stat-tile';
import { StatusBadgeComponent, statusBadgeClass, statusLabel } from './status-badge';

@Component({
  standalone: true,
  imports: [ConfirmDialogComponent],
  template: `
    <app-confirm-dialog title="Suspend" message="Administrators cannot sign in." confirmLabel="Suspend company" [danger]="true"
      [askReason]="askReason" [typeName]="typeName" [blocked]="blocked" [busy]="busy" [error]="error"
      (confirmed)="confirmed.push($event)" (closed)="closed = closed + 1">
      <p class="extra">A field</p>
    </app-confirm-dialog>
  `,
})
class Host {
  askReason = true;
  typeName: string | null = null;
  blocked = false;
  busy = false;
  error: string | null = null;
  confirmed: string[] = [];
  closed = 0;
}

describe('ConfirmDialogComponent', () => {
  let fixture: ComponentFixture<Host>;

  const root = (): HTMLElement => fixture.nativeElement;
  const confirm = () => root().querySelector<HTMLButtonElement>('button[type=submit]')!;

  function open(changes: Partial<Host> = {}): void {
    fixture = TestBed.createComponent(Host);
    Object.assign(fixture.componentInstance, changes);
    fixture.detectChanges();
  }

  function type(selector: string, value: string): void {
    const input = root().querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function submit(): void {
    root().querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    fixture.detectChanges();
  }

  it('says what happens and gives the reason without spaces', () => {
    open();
    expect(root().textContent).toContain('Administrators cannot sign in.');
    expect(root().querySelector('.extra')).not.toBeNull();
    expect(document.activeElement).toBe(root().querySelector('textarea'));
    type('textarea', '  Did not pay  ');
    confirm().click();
    expect(fixture.componentInstance.confirmed).toEqual(['Did not pay']);
  });

  it('needs a reason of 3 to 300 characters', () => {
    open();
    for (const [reason, enabled] of [['', false], ['  ab  ', false], ['abc', true], ['x'.repeat(300), true], ['x'.repeat(301), false]] as const) {
      type('textarea', reason);
      expect(confirm().disabled).withContext(reason).toBe(!enabled);
    }
    submit();
    expect(fixture.componentInstance.confirmed).toEqual([]);
    expect(root().textContent).toContain('Write the reason.');
  });

  it('asks to type the name for destructive actions', () => {
    open({ typeName: 'Acme LLC' });
    type('textarea', 'Did not pay');
    expect(confirm().disabled).toBeTrue();
    type('#confirm-name', 'acme llc');
    expect(confirm().disabled).toBeTrue();
    submit();
    expect(fixture.componentInstance.confirmed).toEqual([]);
    type('#confirm-name', 'Acme LLC ');
    expect(confirm().disabled).toBeFalse();
  });

  it('takes the name as the screen shows it, with one space where it has several', () => {
    open({ typeName: 'Acme  Inc', askReason: false });
    const shown = root().querySelector<HTMLElement>('label[for=confirm-name] span')!.innerText;
    expect(shown).toBe('Acme Inc');
    for (const [name, enabled] of [[shown, true], ['Acme  Inc', true], ['AcmeInc', false]] as const) {
      type('#confirm-name', name);
      expect(confirm().disabled).withContext(name).toBe(!enabled);
    }
  });

  it('waits for the fields of the action', () => {
    open({ blocked: true });
    type('textarea', 'Did not pay');
    expect(confirm().disabled).toBeTrue();
  });

  it('works without a reason', () => {
    open({ askReason: false });
    expect(root().querySelector('textarea')).toBeNull();
    confirm().click();
    expect(fixture.componentInstance.confirmed).toEqual(['']);
  });

  it('does not confirm nor close while it is running', () => {
    open({ askReason: false, busy: true });
    confirm().click();
    submit();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fixture.componentInstance.confirmed).toEqual([]);
    expect(fixture.componentInstance.closed).toBe(0);
  });

  it('closes with Escape and Cancel, and shows why it failed', () => {
    open({ error: 'Stripe did not answer.' });
    expect(root().querySelector('[role=alert]')!.textContent).toContain('Stripe did not answer.');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    Array.from(root().querySelectorAll('button')).find(item => item.textContent!.trim() === 'Cancel')!.click();
    expect(fixture.componentInstance.closed).toBe(2);
  });
});

describe('PagerComponent', () => {
  function open(page: number, size: number, total: number) {
    const fixture = TestBed.createComponent(PagerComponent);
    const pages: number[] = [];
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('size', size);
    fixture.componentRef.setInput('total', total);
    fixture.componentInstance.pageChange.subscribe(value => pages.push(value));
    fixture.detectChanges();
    const [previous, next] = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button'));
    return { text: fixture.nativeElement.textContent as string, previous, next, pages };
  }

  it('moves between pages', () => {
    const middle = open(1, 25, 60);
    expect(middle.text).toContain('26–50 of 60');
    middle.previous.click();
    middle.next.click();
    expect(middle.pages).toEqual([0, 2]);
  });

  it('stops at both ends', () => {
    expect(open(0, 25, 60).previous.disabled).toBeTrue();
    const last = open(2, 25, 60);
    expect(last.text).toContain('51–60 of 60');
    expect(last.next.disabled).toBeTrue();
    expect(open(1, 25, 50).next.disabled).toBeTrue();
  });

  it('is hidden without results', () => {
    expect(open(0, 25, 0).text.trim()).toBe('');
  });

  it('can go back from a page that no longer exists', () => {
    const gone = open(3, 25, 30);
    expect(gone.previous.disabled).toBeFalse();
    expect(gone.next.disabled).toBeTrue();
    gone.previous.click();
    expect(gone.pages).toEqual([1]);
  });
});

describe('status badges', () => {
  it('have one color whatever the capitals', () => {
    expect(statusBadgeClass('ACTIVE')).toBe('ui-badge-success');
    expect(statusBadgeClass('active')).toBe('ui-badge-success');
    expect(statusBadgeClass('past_due')).toBe('ui-badge-warning');
    expect(statusBadgeClass('CANCELED')).toBe('ui-badge-danger');
    expect(statusBadgeClass('TRIALING')).toBe('ui-badge-info');
    expect(statusBadgeClass('something_new')).toBe('ui-badge-neutral');
    expect(statusBadgeClass(null)).toBe('ui-badge-neutral');
  });

  it('read as words', () => {
    expect(statusLabel('PAST_DUE')).toBe('Past due');
    expect(statusLabel('')).toBe('Unknown');
    const fixture = TestBed.createComponent(StatusBadgeComponent);
    fixture.componentRef.setInput('status', 'SUSPENDED');
    fixture.detectChanges();
    const badge: HTMLElement = fixture.nativeElement.querySelector('.ui-badge');
    expect(badge.textContent).toBe('Suspended');
    expect(badge.classList).toContain('ui-badge-danger');
    fixture.componentRef.setInput('label', 'Suspended since May');
    fixture.detectChanges();
    expect(badge.textContent).toBe('Suspended since May');
  });
});

describe('StatTileComponent', () => {
  it('shows 0 as a figure and nothing as --', () => {
    const fixture = TestBed.createComponent(StatTileComponent);
    const value = () => fixture.nativeElement.querySelector('.ui-stat-value').textContent;
    fixture.componentRef.setInput('label', 'Companies');
    fixture.componentRef.setInput('value', 0);
    fixture.detectChanges();
    expect(value()).toBe('0');
    fixture.componentRef.setInput('value', null);
    fixture.detectChanges();
    expect(value()).toBe('--');
  });
});

describe('RecoveryCodesComponent', () => {
  let fixture: ComponentFixture<RecoveryCodesComponent>;
  let done: number;

  beforeEach(() => {
    fixture = TestBed.createComponent(RecoveryCodesComponent);
    done = 0;
    fixture.componentRef.setInput('codes', ['aaaa-1111', 'bbbb-2222']);
    fixture.componentInstance.done.subscribe(() => done++);
    fixture.detectChanges();
  });

  it('cannot be left without acknowledging', () => {
    fixture.componentInstance.finish();
    expect(done).toBe(0);
    fixture.nativeElement.querySelector('input[type=checkbox]').click();
    fixture.componentInstance.finish();
    expect(done).toBe(1);
  });

  it('copies all the codes, and says when it could not', async () => {
    const write = spyOn(navigator.clipboard, 'writeText').and.resolveTo();
    await fixture.componentInstance.copy();
    expect(write).toHaveBeenCalledOnceWith('aaaa-1111\nbbbb-2222');
    expect(fixture.componentInstance.copied()).toBeTrue();
    write.and.rejectWith(new Error('denied'));
    await fixture.componentInstance.copy();
    expect(fixture.componentInstance.copyFailed()).toBeTrue();
  });

  it('downloads them as a text file', async () => {
    let saved: Blob | undefined;
    spyOn(window.URL, 'createObjectURL').and.callFake(blob => { saved = blob as Blob; return 'blob:x'; });
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    fixture.componentInstance.download();
    expect(click).toHaveBeenCalledTimes(1);
    expect(await saved!.text()).toContain('aaaa-1111\r\nbbbb-2222');
  });
});
