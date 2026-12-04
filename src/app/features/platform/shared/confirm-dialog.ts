import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import type { Instance as CalendarOfField } from 'flatpickr/dist/types/instance';
import { ModalComponent } from '../../../shared/modal/modal';

export const REASON_MIN = 3;
export const REASON_MAX = 300;

const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)';

/** Several spaces in a row are one on the screen. */
function asShown(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/**
 * Confirms an action of the platform panel: says in plain words what happens, asks for the reason and,
 * for destructive actions, asks to type a name.
 *
 * Fields of the action itself go in as content, with "blocked" while they are not valid.
 * The dialog stays open until its owner removes it, so a failure can be shown in it. Keyboard focus moves
 * into it, stays in it, and goes back to where it was when it is removed.
 */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ModalComponent],
  template: `
    <app-modal [title]="title" (close)="cancel()">
      <form class="space-y-5" (submit)="submit($event)" novalidate>
        <p class="whitespace-pre-line">{{ message }}</p>

        <ng-content></ng-content>

        <div *ngIf="askReason">
          <label for="confirm-reason" class="ui-label">Reason</label>
          <textarea id="confirm-reason" rows="3" [formControl]="reason" class="form-input" [attr.maxlength]="reasonMax" aria-describedby="confirm-reason-hint"></textarea>
          <p id="confirm-reason-hint" class="ui-hint">Kept in the audit log. {{ reasonMin }} to {{ reasonMax }} characters.</p>
          <p *ngIf="reason.touched && !reasonValid()" class="ui-field-error">Write the reason.</p>
        </div>

        <div *ngIf="typeName">
          <label for="confirm-name" class="ui-label">Type <span class="font-semibold text-white">{{ typeName }}</span> to confirm</label>
          <input id="confirm-name" type="text" [formControl]="name" class="form-input" autocomplete="off" spellcheck="false">
          <p *ngIf="name.touched && !nameValid()" class="ui-field-error">The name is not the same.</p>
        </div>

        <div *ngIf="error" class="ui-alert ui-alert-error" role="alert">{{ error }}</div>

        <div class="flex justify-end gap-3 pt-2">
          <button type="button" (click)="cancel()" [disabled]="busy" class="ui-btn ui-btn-secondary">Cancel</button>
          <button type="submit" [disabled]="busy || !ready()" class="ui-btn" [ngClass]="danger ? 'ui-btn-danger' : 'ui-btn-primary'">
            <span *ngIf="busy" class="ui-spinner" aria-hidden="true"></span>
            {{ busy ? 'Working...' : confirmLabel }}
          </button>
        </div>
      </form>
    </app-modal>
  `,
})
export class ConfirmDialogComponent implements AfterViewInit, OnDestroy {
  private host: HTMLElement = inject(ElementRef).nativeElement;
  private openedFrom = document.activeElement;

  @Input() title = 'Confirm';
  /** What happens, in plain words. Line breaks are kept. */
  @Input() message = '';
  @Input() confirmLabel = 'Confirm';
  @Input() danger = false;
  @Input() askReason = true;
  /** Name that has to be typed, or null. */
  @Input() typeName: string | null = null;
  /** The fields of the action are not valid yet. */
  @Input() blocked = false;
  @Input() busy = false;
  @Input() error: string | null = null;

  /** The reason, without spaces around it ('' when it is not asked). */
  @Output() confirmed = new EventEmitter<string>();
  @Output() closed = new EventEmitter<void>();

  readonly reasonMin = REASON_MIN;
  readonly reasonMax = REASON_MAX;

  reason = new FormControl('', { nonNullable: true, validators: Validators.required });
  name = new FormControl('', { nonNullable: true });

  constructor() {
    document.addEventListener('keydown', this.closeCalendar, true);
  }

  /** The first field, or the last button. A date field would open its calendar over the dialog: then the dialog itself. */
  ngAfterViewInit(): void {
    const field = this.host.querySelector<HTMLElement>('form :is(input, select, textarea):not(:disabled)');
    if (field?.classList.contains('flatpickr-input')) {
      const dialog = this.dialog!;
      dialog.tabIndex = -1;
      dialog.style.outline = 'none';
      dialog.focus();
    } else {
      (field ?? this.focusable().at(-1))?.focus();
    }
  }

  ngOnDestroy(): void {
    document.removeEventListener('keydown', this.closeCalendar, true);
    if (this.openedFrom instanceof HTMLElement && this.openedFrom.isConnected) {
      this.openedFrom.focus();
    }
  }

  @HostListener('keydown.tab', ['$event'])
  @HostListener('keydown.shift.tab', ['$event'])
  keepFocus(event: Event): void {
    const all = this.focusable();
    const back = (event as KeyboardEvent).shiftKey;
    if (document.activeElement === (back ? all[0] : all.at(-1)) || (back && document.activeElement === this.dialog)) {
      event.preventDefault();
      (back ? all.at(-1) : all[0])?.focus();
    }
  }

  reasonValid(): boolean {
    const length = this.reason.value.trim().length;
    return !this.askReason || (length >= REASON_MIN && length <= REASON_MAX);
  }

  nameValid(): boolean {
    return !this.typeName || asShown(this.name.value) === asShown(this.typeName);
  }

  ready(): boolean {
    return !this.blocked && this.reasonValid() && this.nameValid();
  }

  submit(event: Event): void {
    event.preventDefault();
    if (this.busy || !this.ready()) {
      this.reason.markAsTouched();
      this.name.markAsTouched();
      return;
    }
    this.confirmed.emit(this.askReason ? this.reason.value.trim() : '');
  }

  /** Also the Escape key and a click outside. Not while the action is running. */
  cancel(): void {
    if (!this.busy) {
      this.closed.emit();
    }
  }

  private get dialog(): HTMLElement | null {
    return this.host.querySelector<HTMLElement>('[role=dialog]');
  }

  private focusable(): HTMLElement[] {
    return Array.from(this.host.querySelectorAll<HTMLElement>(FOCUSABLE));
  }

  /** With the calendar of a date field open, the Escape key closes the calendar and not the dialog. */
  private closeCalendar = (event: KeyboardEvent): void => {
    const calendar = Array.from(this.host.querySelectorAll<HTMLElement & { _flatpickr?: CalendarOfField }>('.flatpickr-input'))
      .map(input => input._flatpickr)
      .find(picker => picker?.isOpen);
    if (event.key === 'Escape' && calendar) {
      calendar.close();
      event.stopImmediatePropagation();
    }
  };
}
