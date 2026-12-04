import { Component, ElementRef, EnvironmentInjector, OnInit, afterNextRender, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { PlatformAuthService } from '../../../core/services/platform-auth';
import { PlatformSignIn, TotpSetup } from '../../../core/models/platform.models';
import { AuthShellComponent } from '../../../shared/auth-shell/auth-shell';
import { apiErrorMessage } from '../../../shared/utils/download';
import { RecoveryCodesComponent } from '../shared/recovery-codes';

type Step = 'password' | 'code' | 'setup' | 'recovery' | 'request' | 'requested';

/** Sign-in of the platform panel: password, then a code of the authenticator app. */
@Component({
  selector: 'app-platform-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, AuthShellComponent, RecoveryCodesComponent],
  templateUrl: './login.html',
})
export class PlatformLoginComponent implements OnInit {
  private fb = inject(FormBuilder);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private platformAuth = inject(PlatformAuthService);
  private host: HTMLElement = inject(ElementRef).nativeElement;
  // Not the one of the component: the answer may arrive when the page was already left
  private injector = inject(EnvironmentInjector);

  private challenge = '';
  // Opened only once the recovery codes are kept, so that they cannot be skipped
  private signIn: PlatformSignIn | null = null;

  step = signal<Step>('password');
  busy = signal(false);
  errorMessage = signal<string | null>(null);
  showPassword = signal(false);
  useRecoveryCode = signal(false);
  setup = signal<TotpSetup | null>(null);
  keyCopied = signal(false);
  recoveryCodes = signal<string[]>([]);

  passwordForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  codeForm = this.fb.nonNullable.group({
    code: ['', Validators.required],
  });

  requestForm = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  ngOnInit(): void {
    if (this.platformAuth.isSignedIn()) {
      this.enter();
    }
  }

  title(): string {
    switch (this.step()) {
      case 'code': return 'Second step';
      case 'setup': return 'Set up the second step';
      case 'recovery': return 'Keep your recovery codes';
      case 'request': return 'Set or reset your password';
      case 'requested': return 'Check your e-mail';
      default: return 'Sign in';
    }
  }

  subtitle(): string {
    switch (this.step()) {
      case 'code':
        return this.useRecoveryCode()
          ? 'Enter one of the recovery codes you saved. Each one works once.'
          : 'Enter the 6-digit code of your authenticator app.';
      case 'setup': return 'From now on, signing in asks for a code of an authenticator app on your phone.';
      case 'recovery': return 'Each one signs you in once if you lose your phone. They are not shown again.';
      case 'request': return 'We send you a link that works once, for 30 minutes.';
      case 'requested': return 'If that address can use this panel, the link is on its way. It works once, for 30 minutes.';
      default: return 'Private area of Jornixs.';
    }
  }

  submitPassword(): void {
    if (this.busy()) return;
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    const { email, password } = this.passwordForm.getRawValue();
    this.start();
    this.platformAuth.login(email.trim(), password).subscribe({
      next: answer => {
        this.challenge = answer.challenge;
        this.passwordForm.controls.password.reset();
        this.showPassword.set(false);
        if (answer.setupRequired) {
          this.loadSetup();
        } else {
          this.go('code');
        }
      },
      error: err => this.fail(err, 'Could not sign in. Please try again.'),
    });
  }

  private loadSetup(): void {
    this.platformAuth.setupTotp(this.challenge).subscribe({
      next: setup => {
        this.setup.set(setup);
        this.go('setup');
      },
      error: err => this.fail(err, 'Could not start the setup. Please try again.'),
    });
  }

  submitCode(): void {
    if (this.busy()) return;
    const code = this.enteredCode();
    if (!code) {
      this.codeForm.markAllAsTouched();
      return;
    }
    this.start();
    this.platformAuth.verifyTotp(this.challenge, code).subscribe({
      next: signIn => {
        this.signIn = signIn;
        this.challenge = '';
        this.setup.set(null);
        if (signIn.recoveryCodes?.length) {
          this.recoveryCodes.set(signIn.recoveryCodes);
          this.go('recovery');
        } else {
          this.finish();
        }
      },
      error: err => {
        this.codeForm.reset();
        this.fail(err, 'The code could not be checked. Please try again.');
      },
    });
  }

  /** Authenticator apps show the code with a space in the middle. */
  private enteredCode(): string {
    const code = this.codeForm.getRawValue().code.trim();
    return this.useRecoveryCode() ? code : code.replace(/\s+/g, '');
  }

  toggleRecoveryCode(): void {
    this.useRecoveryCode.update(value => !value);
    this.codeForm.reset();
    this.errorMessage.set(null);
  }

  async copyKey(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.setup()?.secret ?? '');
      this.keyCopied.set(true);
    } catch {
      this.errorMessage.set('Could not copy it. Select the key and copy it yourself.');
    }
  }

  /** The recovery codes are kept, or there were none to show. */
  finish(): void {
    if (!this.signIn) return;
    this.platformAuth.openSession(this.signIn);
    this.signIn = null;
    this.recoveryCodes.set([]);
    this.enter();
  }

  submitRequest(): void {
    if (this.busy()) return;
    if (this.requestForm.invalid) {
      this.requestForm.markAllAsTouched();
      return;
    }
    this.start();
    this.platformAuth.requestPassword(this.requestForm.getRawValue().email.trim()).subscribe({
      next: () => this.go('requested'),
      error: err => this.fail(err, 'The e-mail could not be requested. Please try again.'),
    });
  }

  askForPassword(): void {
    this.requestForm.reset({ email: this.passwordForm.controls.email.value });
    this.go('request');
  }

  restart(): void {
    this.challenge = '';
    this.setup.set(null);
    this.go('password');
  }

  private start(): void {
    this.errorMessage.set(null);
    this.busy.set(true);
  }

  private go(step: Step): void {
    this.busy.set(false);
    this.errorMessage.set(null);
    this.useRecoveryCode.set(false);
    this.keyCopied.set(false);
    this.codeForm.reset();
    this.step.set(step);
    afterNextRender(() => this.focus(step), { injector: this.injector });
  }

  /** What had the focus is gone with the step before: it goes to the first field, or to the title when there is only something to read. */
  private focus(step: Step): void {
    if (step === 'recovery' || step === 'requested') {
      const title = this.host.querySelector('h1');
      if (title) {
        title.tabIndex = -1;
        title.style.outline = 'none';
        title.focus();
      }
      return;
    }
    // In the setup the code to scan is above the field, and has to stay in sight
    this.host.querySelector('input')?.focus({ preventScroll: step === 'setup' });
  }

  private async fail(err: any, fallback: string): Promise<void> {
    const message = await apiErrorMessage(err, fallback);
    if (err?.error?.code === 'CHALLENGE_EXPIRED') {
      this.restart();
    }
    this.busy.set(false);
    this.errorMessage.set(message);
  }

  /** Where the last session ended, or the overview. Only addresses of the panel are followed. */
  private enter(): void {
    const next = this.route.snapshot.queryParamMap.get('next') ?? '';
    const inside = /^\/platform(?=[/?]|$)/.test(next) && !next.startsWith('/platform/login');
    this.router.navigateByUrl(inside ? next : '/platform');
  }
}
