import { Component, EventEmitter, Input, Output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { saveBlob } from '../../../shared/utils/download';

/** One-use recovery codes, shown once. Nothing goes on until their owner says they are kept. */
@Component({
  selector: 'app-recovery-codes',
  standalone: true,
  imports: [CommonModule],
  template: `
    <ul class="ui-inset grid grid-cols-1 gap-x-6 gap-y-2 p-4 font-mono text-sm text-white sm:grid-cols-2" aria-label="Recovery codes">
      @for (code of codes; track code) {
        <li class="break-all">{{ code }}</li>
      }
    </ul>

    <div class="mt-4 flex flex-wrap gap-3">
      <button type="button" (click)="copy()" class="ui-btn ui-btn-secondary ui-btn-sm">{{ copied() ? 'Copied' : 'Copy' }}</button>
      <button type="button" (click)="download()" class="ui-btn ui-btn-secondary ui-btn-sm">Download</button>
    </div>
    <p *ngIf="copyFailed()" class="ui-field-error" role="alert">Could not copy them. Select the codes and copy them yourself.</p>

    <label class="mt-6 flex items-start gap-3 text-sm text-mist-200">
      <input #box type="checkbox" class="form-checkbox mt-0.5" [checked]="kept()" (change)="kept.set(box.checked)">
      <span>I saved these codes in a safe place.</span>
    </label>

    <button type="button" (click)="finish()" [disabled]="!kept()" class="ui-btn ui-btn-primary ui-btn-lg mt-6 w-full">{{ doneLabel }}</button>
  `,
})
export class RecoveryCodesComponent {
  @Input() codes: string[] = [];
  @Input() doneLabel = 'Done';
  @Output() done = new EventEmitter<void>();

  kept = signal(false);
  copied = signal(false);
  copyFailed = signal(false);

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.codes.join('\n'));
      this.copied.set(true);
      this.copyFailed.set(false);
    } catch {
      this.copyFailed.set(true);
    }
  }

  download(): void {
    const text = ['Jornixs platform panel: recovery codes. Each one works once.', '', ...this.codes, ''].join('\r\n');
    saveBlob(new Blob([text], { type: 'text/plain' }), 'jornixs-platform-recovery-codes.txt');
  }

  finish(): void {
    if (this.kept()) {
      this.done.emit();
    }
  }
}
