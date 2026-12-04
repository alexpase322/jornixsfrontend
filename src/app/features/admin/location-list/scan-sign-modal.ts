import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Observable, of, switchMap } from 'rxjs';
import { LocationSign, WorkLocation } from '../../../core/models/work-location.models';
import { CompanyService } from '../../../core/services/company';
import { WorkLocationService } from '../../../core/services/work-location';
import { NotificationService } from '../../../core/services/notification';
import { ModalComponent } from '../../../shared/modal/modal';
import { apiErrorMessage, saveBlob } from '../../../shared/utils/download';
import { suggestedTimeZone, timeZoneGroups } from '../../../shared/utils/time-zones';

/** The scan sign of one workplace: create it, print it, copy its link for an NFC card, or replace it. */
@Component({
  selector: 'app-scan-sign-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ModalComponent],
  templateUrl: './scan-sign-modal.html',
})
export class ScanSignModalComponent implements OnInit, OnDestroy {
  private locationService = inject(WorkLocationService);
  private companyService = inject(CompanyService);
  private notifications = inject(NotificationService);

  @Input({ required: true }) workplace!: WorkLocation;
  @Output() close = new EventEmitter<void>();

  sign = signal<LocationSign | null>(null);
  isLoading = signal(true);
  isSaving = signal(false);
  isDownloading = signal(false);
  confirmingReplace = signal(false);
  // The company has no time zone yet: it is asked before the first sign is created
  needsTimeZone = signal(false);
  errorMessage = signal<string | null>(null);
  qrUrl = signal<string | null>(null);
  private destroyed = false;

  readonly timeZoneGroups = timeZoneGroups();
  readonly timeZone = new FormControl(suggestedTimeZone(), { nonNullable: true });

  ngOnInit(): void {
    this.locationService.getSign(this.workplace.id).subscribe({
      next: sign => {
        this.needsTimeZone.set(!sign.timeZone);
        this.applySign(sign);
        this.isLoading.set(false);
      },
      error: async err => {
        this.isLoading.set(false);
        this.errorMessage.set(await apiErrorMessage(err, 'Could not load the scan sign.'));
      }
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.clearQr();
  }

  createSign(): void {
    const saveZone: Observable<unknown> = this.needsTimeZone() ? this.companyService.setTimeZone(this.timeZone.value) : of(null);
    this.save(saveZone.pipe(switchMap(() => this.locationService.createSign(this.workplace.id))), 'Could not create the scan sign.');
  }

  replaceSign(): void {
    this.save(this.locationService.replaceSign(this.workplace.id), 'Could not replace the link.', () => {
      this.notifications.success('Link replaced. Print the new sign and rewrite the NFC card.');
    });
  }

  private save(request: Observable<LocationSign>, fallback: string, done?: () => void): void {
    this.isSaving.set(true);
    this.errorMessage.set(null);
    request.subscribe({
      next: sign => {
        this.isSaving.set(false);
        this.confirmingReplace.set(false);
        this.needsTimeZone.set(false);
        this.applySign(sign);
        done?.();
      },
      error: async err => {
        this.isSaving.set(false);
        if (err?.error?.code === 'TIME_ZONE_REQUIRED') {
          this.needsTimeZone.set(true);
        }
        this.errorMessage.set(await apiErrorMessage(err, fallback));
      }
    });
  }

  async copyLink(input: HTMLInputElement): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.sign()?.url ?? '');
      this.notifications.success('Link copied');
    } catch {
      input.select();
      this.notifications.info('Press Ctrl+C (or Cmd+C) to copy the selected link.');
    }
  }

  downloadPdf(): void {
    this.isDownloading.set(true);
    this.locationService.downloadSignPdf(this.workplace.id).subscribe({
      next: blob => {
        this.isDownloading.set(false);
        saveBlob(blob, `scan-sign-${this.workplace.name.replace(/[^\w-]+/g, '_')}.pdf`);
      },
      error: async err => {
        this.isDownloading.set(false);
        this.errorMessage.set(await apiErrorMessage(err, 'Could not download the sign.'));
      }
    });
  }

  private applySign(sign: LocationSign): void {
    this.sign.set(sign);
    this.clearQr();
    if (!sign.url) {
      return;
    }
    // The image needs the session token, so it cannot be a plain <img src>
    this.locationService.getSignQr(this.workplace.id).subscribe({
      next: blob => {
        if (this.destroyed || this.sign() !== sign) return;
        this.qrUrl.set(URL.createObjectURL(blob));
      },
      error: async err => this.errorMessage.set(await apiErrorMessage(err, 'Could not load the QR code.'))
    });
  }

  private clearQr(): void {
    const url = this.qrUrl();
    if (url) {
      URL.revokeObjectURL(url);
      this.qrUrl.set(null);
    }
  }
}
