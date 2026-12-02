import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './modal.html',
})
export class ModalComponent {
  @Input() title: string = 'Notice';
  @Output() close = new EventEmitter<void>();

  /** The Escape key closes the dialog, like the close button and a click outside it. */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    this.close.emit();
  }
}
