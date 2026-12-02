import { Pipe, PipeTransform } from '@angular/core';

// U+2060 WORD JOINER: an invisible character that forbids a line break where it stands
const WORD_JOINER = String.fromCharCode(0x2060);

/**
 * Keeps IRS form names such as "W-2" or "W-4" on one line. Browsers may break a line after
 * any hyphen, which leaves "W-" at the end of a line and the number at the start of the next.
 */
@Pipe({
  name: 'noBreakForms',
  standalone: true,
})
export class NoBreakFormsPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return (value ?? '').replace(/\bW-(?=\d)/g, 'W-' + WORD_JOINER);
  }
}
