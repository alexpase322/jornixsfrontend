import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { PlatformAuthService } from '../../../core/services/platform-auth';
import { AuthShellComponent } from '../../../shared/auth-shell/auth-shell';
import { apiErrorMessage } from '../../../shared/utils/download';

const MIN_LENGTH = 12;

/** Opened from the e-mailed link: sets the password of a platform owner. */
@Component({
  selector: 'app-platform-reset-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink, AuthShellComponent],
  templateUrl: './reset-password.html',
})
export class PlatformResetPasswordComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private location = inject(Location);
  private platformAuth = inject(PlatformAuthService);

  private token = '';

  linkMissing = signal(false);
  busy = signal(false);
  saved = signal(false);
  errorMessage = signal<string | null>(null);

  form = inject(FormBuilder).nonNullable.group({
    password: ['', [Validators.required, Validators.minLength(MIN_LENGTH)]],
    repeated: ['', Validators.required],
  });

  ngOnInit(): void {
    this.token = this.route.snapshot.queryParamMap.get('token') ?? '';
    this.linkMissing.set(!this.token);
    if (this.token) {
      // Out of the address bar and the history
      this.location.replaceState('/platform/reset-password');
    }
  }

  differs(): boolean {
    const { password, repeated } = this.form.getRawValue();
    return !!repeated && password !== repeated;
  }

  submit(): void {
    if (this.busy() || !this.token) return;
    if (this.form.invalid || this.differs()) {
      this.form.markAllAsTouched();
      return;
    }
    this.errorMessage.set(null);
    this.busy.set(true);
    this.platformAuth.resetPassword(this.token, this.form.getRawValue().password).subscribe({
      next: () => {
        this.busy.set(false);
        this.token = '';
        this.form.reset();
        this.saved.set(true);
      },
      error: async err => {
        this.errorMessage.set(await apiErrorMessage(err, 'The password could not be saved. Please try again.'));
        this.busy.set(false);
      },
    });
  }
}
