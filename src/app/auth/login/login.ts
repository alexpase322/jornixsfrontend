import { Component, signal } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../core/services/auth';
import { RouterLink } from '@angular/router';
import { AuthShellComponent } from '../../shared/auth-shell/auth-shell';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule, // Importante para usar formularios reactivos
    RouterLink,
    AuthShellComponent
  ],
  templateUrl: './login.html',
  styleUrl: './login.css'
})
export class LoginComponent {
  loginForm: FormGroup;
  errorMessage: string | null = null;
  isSubmitting = signal(false);
  showPassword = signal(false);

  constructor(
    private fb: FormBuilder,
    private authService: AuthService
  ) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]]
    });
  }

  onLogin(): void {
    // Resetear el mensaje de error en cada intento
    this.errorMessage = null;

    if (this.loginForm.valid && !this.isSubmitting()) {
      this.isSubmitting.set(true);
      this.authService.login(this.loginForm.value).subscribe({
        // El éxito se maneja dentro del servicio (redirige al dashboard)
        complete: () => this.isSubmitting.set(false),
        error: (err) => {
          console.error('Login error:', err);
          this.isSubmitting.set(false);
          this.errorMessage = err?.error?.message || 'Invalid credentials. Please try again.';
        }
      });
    }
  }
}
