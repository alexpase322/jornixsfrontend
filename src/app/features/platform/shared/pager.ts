import { Component, EventEmitter, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

/** Previous / next under a paged list. Pages are counted from 0, as in the API. */
@Component({
  selector: 'app-pager',
  standalone: true,
  imports: [CommonModule],
  template: `
    <nav *ngIf="total > 0" class="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] px-5 py-4 text-sm text-mist-400 sm:px-6" aria-label="Pages">
      <p role="status">{{ first }}–{{ last }} of {{ total }}</p>
      <div class="flex gap-2">
        <button type="button" class="ui-btn ui-btn-secondary ui-btn-sm" [disabled]="disabled || page <= 0" (click)="go(page - 1)">Previous</button>
        <button type="button" class="ui-btn ui-btn-secondary ui-btn-sm" [disabled]="disabled || page >= lastPage" (click)="go(page + 1)">Next</button>
      </div>
    </nav>
  `,
})
export class PagerComponent {
  @Input() page = 0;
  @Input() size = 25;
  @Input() total = 0;
  @Input() disabled = false;
  @Output() pageChange = new EventEmitter<number>();

  get lastPage(): number {
    return Math.max(0, Math.ceil(this.total / Math.max(1, this.size)) - 1);
  }

  get first(): number {
    return Math.min(this.total, this.page * this.size + 1);
  }

  get last(): number {
    return Math.min(this.total, (this.page + 1) * this.size);
  }

  go(page: number): void {
    const target = Math.min(Math.max(0, page), this.lastPage);
    if (!this.disabled && target !== this.page) {
      this.pageChange.emit(target);
    }
  }
}
