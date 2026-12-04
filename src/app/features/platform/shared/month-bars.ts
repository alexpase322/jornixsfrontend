import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface MonthValue {
  /** "2026-12" */
  month: string;
  value: number;
}

const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** One figure month by month, in bars. The same figures can be read in a table. */
@Component({
  selector: 'app-month-bars',
  standalone: true,
  imports: [CommonModule],
  template: `
    <figure class="ui-card h-full p-5 sm:p-6">
      <figcaption>
        <h2 class="ui-h3">{{ title }}</h2>
        <p *ngIf="hint" class="mt-1 text-sm text-mist-400">{{ hint }}</p>
      </figcaption>

      <div class="mt-5 flex h-44 items-stretch" aria-hidden="true">
        @for (item of data; track item.month; let last = $last) {
          <div class="group relative flex min-w-0 flex-1 flex-col">
            <div class="relative flex flex-1 items-end justify-center border-b border-white/[0.14] px-px pt-6 sm:px-1">
              <div class="relative w-full max-w-6 rounded-t bg-accent-400/80 transition-colors group-hover:bg-accent-300" [class.!bg-accent-300]="last" [style.height.%]="height(item.value)">
                @if (labelled(item.value)) {
                  <span class="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap font-mono text-[0.6875rem] text-mist-200 group-hover:invisible">{{ format(item.value) }}</span>
                }
                <span class="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-ink-700 px-2 py-1 font-mono text-xs text-white shadow-float group-hover:block">{{ name(item.month, true) }}: {{ format(item.value) }}</span>
              </div>
            </div>
            <span class="mt-2 text-center text-[0.625rem] leading-none text-mist-400">{{ name(item.month) }}</span>
          </div>
        }
      </div>

      <details class="mt-4 text-sm">
        <summary class="ui-focus w-fit cursor-pointer rounded text-mist-400 transition-colors hover:text-white">Show as a table</summary>
        <div class="mt-3 max-h-64 overflow-y-auto">
          <table class="ui-table ui-table-sm">
            <caption class="sr-only">{{ title }}</caption>
            <thead><tr><th scope="col">Month</th><th scope="col" class="text-right">{{ unit }}</th></tr></thead>
            <tbody>
              @for (item of data; track item.month) {
                <tr><td>{{ name(item.month, true) }}</td><td class="text-right font-mono">{{ format(item.value) }}</td></tr>
              }
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  `,
  styles: [':host { display: block; }'],
})
export class MonthBarsComponent {
  @Input() title = '';
  @Input() hint: string | null = null;
  /** What is counted: heading of the column of figures. */
  @Input() unit = 'Total';
  @Input() data: MonthValue[] = [];
  @Input() format: (value: number) => string = value => value.toLocaleString('en-US');

  private get max(): number {
    return Math.max(0, ...this.data.map(item => item.value));
  }

  /** The highest bar is full height; anything above zero can be seen. */
  height(value: number): number {
    return value > 0 ? Math.max(2, value / this.max * 100) : 0;
  }

  /** Only the highest month is written on the chart. */
  labelled(value: number): boolean {
    return value > 0 && value === this.max && this.data.filter(item => item.value === value).length === 1;
  }

  name(month: string, withYear = false): string {
    const [year, number] = month.split('-');
    const name = NAMES[Number(number) - 1] ?? month;
    return withYear && name !== month ? `${name} ${year}` : name;
  }
}
