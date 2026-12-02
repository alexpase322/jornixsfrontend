import { Directive, ElementRef, Inject, OnDestroy, OnInit, PLATFORM_ID, forwardRef } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import flatpickr from 'flatpickr';
import { Instance as FlatpickrInstance } from 'flatpickr/dist/types/instance';

/**
 * Date picker for reactive forms: `<input appDatePicker formControlName="payDate">`.
 * The user always sees MM/DD/YYYY; the form control holds the ISO value (YYYY-MM-DD)
 * the API expects.
 */
@Directive({
  selector: 'input[appDatePicker]',
  standalone: true,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => DatePickerDirective), multi: true }],
})
export class DatePickerDirective implements ControlValueAccessor, OnInit, OnDestroy {
  private picker?: FlatpickrInstance;
  private pendingValue: string | null = null;
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  constructor(
    private el: ElementRef<HTMLInputElement>,
    @Inject(PLATFORM_ID) private platformId: Object
  ) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    this.el.nativeElement.placeholder ||= 'MM/DD/YYYY';
    this.picker = flatpickr(this.el.nativeElement, {
      dateFormat: 'm/d/Y',
      allowInput: true,
      onChange: (selectedDates) => {
        this.onChange(selectedDates[0] ? toIso(selectedDates[0]) : '');
      },
      onClose: () => this.onTouched(),
    });
    if (this.pendingValue) {
      this.picker.setDate(this.pendingValue, false, 'Y-m-d');
    }
  }

  ngOnDestroy(): void {
    this.picker?.destroy();
  }

  writeValue(value: string | null): void {
    this.pendingValue = value || null;
    if (!this.picker) return;
    if (value) {
      this.picker.setDate(value, false, 'Y-m-d');
    } else {
      this.picker.clear(false);
    }
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.el.nativeElement.disabled = isDisabled;
  }
}

/** Local calendar date as YYYY-MM-DD (never shifted by the time zone). */
export function toIso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
