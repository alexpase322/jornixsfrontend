import { Component, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { AuthService } from '../../core/services/auth';
import { AuthShellComponent } from '../../shared/auth-shell/auth-shell';

@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, AuthShellComponent],
  templateUrl: './forgot-password.html',
})
export class ForgotPasswordComponent {
  forgotPasswordForm: FormGroup;
  successMessage = signal<string | null>(null);

  constructor(private fb: FormBuilder, private authService: AuthService) {
    this.forgotPasswordForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]]
    });
  }

  onSubmit(): void {
    if (this.forgotPasswordForm.invalid) return;
    this.authService.requestPasswordReset(this.forgotPasswordForm.value).subscribe(message => {
      this.successMessage.set(message);
    });
  }
}