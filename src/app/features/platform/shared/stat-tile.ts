import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';

/** One figure of the panel, with its name and an explanation. */
@Component({
  selector: 'app-stat-tile',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="ui-stat h-full" [ngClass]="toneClass">
      <h3 class="ui-stat-label">{{ label }}</h3>
      <p class="ui-stat-value">{{ value ?? '--' }}</p>
      <p *ngIf="hint" class="mt-1 text-xs text-mist-400">{{ hint }}</p>
    </div>
  `,
  styles: [':host { display: block; }'],
})
export class StatTileComponent {
  @Input() label = '';
  @Input() value: string | number | null = null;
  @Input() hint: string | null = null;
  @Input() tone: 'neutral' | 'warning' | 'danger' = 'neutral';

  get toneClass(): string {
    switch (this.tone) {
      case 'warning':
        return '!border-amber-400/40';
      case 'danger':
        return '!border-red-400/40';
      default:
        return '';
    }
  }
}
