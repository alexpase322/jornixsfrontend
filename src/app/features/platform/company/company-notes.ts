import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { NotificationService } from '../../../core/services/notification';
import { PlatformService } from '../../../core/services/platform';
import { CompanyNote } from '../../../core/models/platform.models';
import { apiErrorMessage } from '../../../shared/utils/download';
import { formatUtcDateTime } from '../../../shared/utils/utc-time';
import { ConfirmDialogComponent } from '../shared/confirm-dialog';

const NOTE_MAX = 2000;

/** What the platform owners want to remember about the company. The company never sees it. */
@Component({
  selector: 'app-company-notes',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ConfirmDialogComponent],
  templateUrl: './company-notes.html',
})
export class CompanyNotesComponent {
  private platform = inject(PlatformService);
  private notifications = inject(NotificationService);

  @Input({ required: true }) companyId!: number;
  @Input({ required: true }) notes: CompanyNote[] = [];

  @Output() changed = new EventEmitter<void>();

  text = new FormControl('', { nonNullable: true });
  isSaving = signal(false);
  saveError = signal<string | null>(null);

  deleting = signal<CompanyNote | null>(null);
  isDeleting = signal(false);
  deleteError = signal<string | null>(null);

  readonly noteMax = NOTE_MAX;
  readonly formatDateTime = formatUtcDateTime;

  canSave(): boolean {
    const length = this.text.value.trim().length;
    return !this.isSaving() && length > 0 && length <= NOTE_MAX;
  }

  save(event: Event): void {
    event.preventDefault();
    if (!this.canSave()) return;
    this.isSaving.set(true);
    this.saveError.set(null);
    this.platform.addNote(this.companyId, this.text.value.trim()).subscribe({
      next: () => {
        this.isSaving.set(false);
        this.text.reset();
        this.notifications.success('Note saved');
        this.changed.emit();
      },
      error: async err => {
        this.isSaving.set(false);
        this.saveError.set(await apiErrorMessage(err, 'The note could not be saved. Please try again.'));
      }
    });
  }

  askDelete(note: CompanyNote): void {
    this.deleteError.set(null);
    this.deleting.set(note);
  }

  delete(note: CompanyNote): void {
    if (this.isDeleting()) return;
    this.isDeleting.set(true);
    this.deleteError.set(null);
    this.platform.deleteNote(note.id).subscribe({
      next: () => {
        this.isDeleting.set(false);
        this.deleting.set(null);
        this.notifications.success('Note deleted');
        this.changed.emit();
      },
      error: async err => {
        this.isDeleting.set(false);
        this.deleteError.set(await apiErrorMessage(err, 'The note could not be deleted. Please try again.'));
      }
    });
  }
}
