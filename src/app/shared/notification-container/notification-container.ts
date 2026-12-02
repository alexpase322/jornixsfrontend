import { Component, inject } from '@angular/core';
import { NotificationService } from '../../core/services/notification';

@Component({
  selector: 'app-notification-container',
  standalone: true,
  template: `
    <div class="pointer-events-none fixed inset-x-4 top-4 z-[60] flex flex-col items-end gap-2 sm:left-auto sm:w-full sm:max-w-sm" aria-live="polite">
      @for (notification of notificationService.notifications(); track notification.id) {
        <div
          class="pointer-events-auto flex w-full animate-slide-in items-start gap-3 rounded-xl border border-white/10 bg-ink-700 px-4 py-3 text-sm text-mist-100 shadow-float"
          [attr.role]="notification.type === 'error' ? 'alert' : 'status'"
        >
          <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full" [class]="dotClass(notification.type)" aria-hidden="true"></span>
          <span class="min-w-0 flex-1 leading-relaxed">{{ notification.message }}</span>
          <button
            type="button"
            (click)="notificationService.dismiss(notification.id)"
            class="ui-focus -mr-1.5 -mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-mist-400 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Dismiss"
          >
            <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      }
    </div>
  `
})
export class NotificationContainerComponent {
  notificationService = inject(NotificationService);

  /** The dot carries the color; the message itself always says what happened. */
  dotClass(type: string): string {
    switch (type) {
      case 'success':
        return 'bg-emerald-400';
      case 'error':
        return 'bg-red-400';
      case 'warning':
        return 'bg-amber-400';
      case 'info':
      default:
        return 'bg-accent-400';
    }
  }
}
