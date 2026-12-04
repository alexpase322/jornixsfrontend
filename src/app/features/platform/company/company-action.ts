import { Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, map } from 'rxjs';
import { AuthService } from '../../../core/services/auth';
import { NotificationService } from '../../../core/services/notification';
import { PlatformService } from '../../../core/services/platform';
import { PlatformCompanyDetail } from '../../../core/models/platform.models';
import { DatePickerDirective } from '../../../shared/directives/date-picker';
import { apiErrorMessage } from '../../../shared/utils/download';
import { ConfirmDialogComponent } from '../shared/confirm-dialog';
import { companyToday } from '../shared/format';

export type CompanyActionKind = 'view-as' | 'edit' | 'suspend' | 'reactivate' | 'free-access' | 'end-free-access';

interface Texts {
  title: string;
  message: string;
  confirmLabel: string;
  /** Said when it is done. */
  done: string;
}

/** Dialog of one action on a company. */
@Component({
  selector: 'app-company-action',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, ConfirmDialogComponent, DatePickerDirective],
  template: `
    <app-confirm-dialog [title]="texts.title" [message]="texts.message" [confirmLabel]="texts.confirmLabel"
      [danger]="kind === 'suspend'" [typeName]="kind === 'suspend' ? detail.company.name : null"
      [blocked]="blocked()" [busy]="busy()" [error]="error()" (confirmed)="run($event)" (closed)="closed.emit()">

      @if (kind === 'view-as' && !hasAdministrator) {
        <div class="ui-alert ui-alert-warning">No administrator of this company can sign in, so there is nobody to view it as.</div>
      }

      @if (kind === 'edit') {
        <div [formGroup]="details" class="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div class="sm:col-span-2">
            <label for="edit-name" class="ui-label">Company name</label>
            <input id="edit-name" type="text" formControlName="companyName" class="form-input" maxlength="255" autocomplete="off">
            <p *ngIf="details.controls.companyName.invalid && details.controls.companyName.touched" class="ui-field-error">Enter the name.</p>
          </div>
          <div class="sm:col-span-2">
            <label for="edit-address" class="ui-label">Address</label>
            <input id="edit-address" type="text" formControlName="address" class="form-input" maxlength="255" autocomplete="off">
          </div>
          <div>
            <label for="edit-phone" class="ui-label">Phone number</label>
            <input id="edit-phone" type="tel" formControlName="phoneNumber" class="form-input" maxlength="255" autocomplete="off">
          </div>
          <div>
            <label for="edit-ein" class="ui-label">New EIN</label>
            <input id="edit-ein" type="text" formControlName="ein" class="form-input font-mono" maxlength="255" autocomplete="off" aria-describedby="edit-ein-hint">
            <p id="edit-ein-hint" class="ui-hint">
              {{ detail.company.einLast4 ? 'Now it ends in ' + detail.company.einLast4 + '.' : 'There is none.' }} Leave it empty to keep it as it is.
            </p>
          </div>
        </div>
      }

      @if (kind === 'free-access') {
        <div [formGroup]="freeAccess">
          <label for="free-until" class="ui-label">Free until (included)</label>
          <input id="free-until" appDatePicker formControlName="until" type="text" class="form-input cursor-pointer sm:max-w-xs" autocomplete="off">
          <p *ngIf="freeAccess.value.until && freeAccess.value.until < today" class="ui-field-error">Choose today or a later day.</p>
        </div>
      }
    </app-confirm-dialog>
  `,
})
export class CompanyActionComponent implements OnInit {
  private platform = inject(PlatformService);
  private authService = inject(AuthService);
  private notifications = inject(NotificationService);
  private fb = inject(FormBuilder);

  @Input({ required: true }) kind!: CompanyActionKind;
  @Input({ required: true }) detail!: PlatformCompanyDetail;

  /** The company changed. */
  @Output() done = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();

  busy = signal(false);
  error = signal<string | null>(null);

  texts: Texts = { title: '', message: '', confirmLabel: '', done: '' };
  today = '';
  hasAdministrator = false;

  details = this.fb.nonNullable.group({
    companyName: ['', [Validators.required, Validators.pattern(/\S/)]],
    address: [''],
    phoneNumber: [''],
    ein: [''],
  });
  freeAccess = this.fb.nonNullable.group({ until: ['', Validators.required] });

  ngOnInit(): void {
    const { company, administrators } = this.detail;
    this.texts = this.textsOf(this.kind, company.name);
    this.today = companyToday(company.timeZone);
    this.hasAdministrator = administrators.some(admin => admin.active);
    this.details.patchValue({
      companyName: company.name,
      address: company.address ?? '',
      phoneNumber: company.phoneNumber ?? '',
    });
    this.freeAccess.setValue({ until: company.freeAccessUntil ?? '' });
  }

  blocked(): boolean {
    switch (this.kind) {
      case 'view-as':
        return !this.hasAdministrator;
      case 'edit':
        return this.details.invalid;
      case 'free-access':
        return this.freeAccess.invalid || this.freeAccess.getRawValue().until < this.today;
      default:
        return false;
    }
  }

  run(reason: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(null);
    this.request(reason).subscribe({
      next: () => {
        // The view leaves this page by itself
        if (this.kind !== 'view-as') {
          this.notifications.success(this.texts.done);
          this.done.emit();
        }
      },
      error: async err => {
        this.busy.set(false);
        this.error.set(await apiErrorMessage(err, 'It could not be done. Please try again.'));
      }
    });
  }

  private request(reason: string): Observable<void> {
    const id = this.detail.company.id;
    switch (this.kind) {
      case 'view-as':
        return this.platform.viewAs(id, reason).pipe(map(grant => this.authService.startViewAs(grant)));
      case 'edit': {
        const { companyName, address, phoneNumber, ein } = this.details.getRawValue();
        return this.platform.updateCompany(id, {
          companyName: companyName.trim(),
          address: address.trim(),
          phoneNumber: phoneNumber.trim(),
          ein: ein.trim() || null,
          reason,
        });
      }
      case 'suspend':
        return this.platform.suspendCompany(id, reason);
      case 'reactivate':
        return this.platform.reactivateCompany(id, reason);
      case 'free-access':
        return this.platform.setFreeAccess(id, this.freeAccess.getRawValue().until, reason);
      case 'end-free-access':
        return this.platform.setFreeAccess(id, null, reason);
    }
  }

  private textsOf(kind: CompanyActionKind, name: string): Texts {
    switch (kind) {
      case 'view-as':
        return {
          title: 'View as company',
          message: `You will see ${name} the way its administrator does, in this tab and for up to 30 minutes. Nothing can be changed or downloaded. It is recorded in the audit log.`,
          confirmLabel: 'View company',
          done: '',
        };
      case 'edit':
        return {
          title: 'Edit company details',
          message: 'The company sees the new details at once, also in its reports and tax forms.',
          confirmLabel: 'Save details',
          done: 'Company details saved',
        };
      case 'suspend':
        return {
          title: 'Suspend company',
          message: `The administrators of ${name} cannot sign in, and the sessions they have open stop. They are told to contact Jornixs support.\n`
            + 'Workers keep recording time and reading their pay stubs. New workers cannot register, and the company gets no scheduled e-mails.\n'
            + 'The Stripe subscription is not touched: it goes on being charged unless you cancel it.',
          confirmLabel: 'Suspend company',
          done: `${name} is suspended`,
        };
      case 'reactivate':
        return {
          title: 'Reactivate company',
          message: `The administrators of ${name} can sign in again. Their subscription, or free access, still has to allow it.`,
          confirmLabel: 'Reactivate company',
          done: `${name} is not suspended any more`,
        };
      case 'free-access':
        return {
          title: 'Free access',
          message: `${name} can be used without an active Stripe subscription through this day. The limit of workers of its plan still applies, and a subscription it already has goes on being charged.`,
          confirmLabel: 'Give free access',
          done: 'Free access saved',
        };
      case 'end-free-access':
        return {
          title: 'End free access',
          message: `${name} needs an active Stripe subscription from now on. Without one, nobody in the company can sign in.`,
          confirmLabel: 'End free access',
          done: 'Free access ended',
        };
    }
  }
}
