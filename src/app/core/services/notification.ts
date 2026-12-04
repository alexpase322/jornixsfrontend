import { Injectable, signal } from '@angular/core';

export type NotificationType = 'success' | 'error' | 'warning' | 'info';

export interface Notification {
  id: number;
  message: string;
  type: NotificationType;
  /** Stays until it is dismissed. */
  sticky?: boolean;
}

@Injectable({
  providedIn: 'root'
})
export class NotificationService {
  private nextId = 0;
  public notifications = signal<Notification[]>([]);

  show(message: string, type: NotificationType = 'info', durationMs = 5000): void {
    // A refusal can reach the screen twice: from the interceptor and from the page that made the request
    const shown = this.notifications().find(n => n.message === message);
    if (shown && (type === 'error' || type === 'warning')) {
      if (shown.type !== type || shown.sticky) {
        return;
      }
      this.dismiss(shown.id);
    }

    const id = this.nextId++;
    const notification: Notification = { id, message, type, sticky: durationMs <= 0 };

    this.notifications.update(list => [...list, notification]);

    if (durationMs > 0) {
      setTimeout(() => this.dismiss(id), durationMs);
    }
  }

  success(message: string, durationMs = 5000): void {
    this.show(message, 'success', durationMs);
  }

  error(message: string, durationMs = 7000): void {
    this.show(message, 'error', durationMs);
  }

  warning(message: string, durationMs = 5000): void {
    this.show(message, 'warning', durationMs);
  }

  info(message: string, durationMs = 5000): void {
    this.show(message, 'info', durationMs);
  }

  dismiss(id: number): void {
    this.notifications.update(list => list.filter(n => n.id !== id));
  }

  clear(): void {
    this.notifications.set([]);
  }
}
