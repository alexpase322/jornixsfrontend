import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../core/services/auth';
import { RegistrationInfo } from '../../core/models/payroll.models';
import { W4FieldsComponent, buildW4Form, w4FromForm } from '../../shared/w4-fields/w4-fields';
import { AuthShellComponent } from '../../shared/auth-shell/auth-shell';

@Component({
  selector: 'app-complete-registration',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, W4FieldsComponent, AuthShellComponent],
  templateUrl: './complete-registration.html',
})
export class CompleteRegistrationComponent implements OnInit {
  // 1099 contractors: profile + W-9 information
  registrationForm: FormGroup;
  // W-2 employees: password + Form W-4
  w2Password = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(8)] });
  w4Form: FormGroup;

  registrationToken: string | null = null;
  // Who the invitation is for. Null until the invitation has been looked up.
  info = signal<RegistrationInfo | null>(null);
  errorMessage = signal<string | null>(null);
  isSubmitting = signal(false);

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private route: ActivatedRoute, // Para leer parámetros de la URL
    private router: Router
  ) {
    this.registrationForm = this.fb.group({
      fullName: ['', Validators.required],
      password: ['', [Validators.required, Validators.minLength(8)]],
      streetAddress: ['', Validators.required],
      cityStateZip: ['', [
        Validators.required,
        // Valida el formato: "Ciudad, ST 12345" o "Ciudad, ST 12345-6789"
        Validators.pattern(/^.+,\s*[A-Z]{2}\s+\d{5}(-\d{4})?$/)
      ]],
      ssn: ['', [Validators.required, Validators.pattern('^(?!000|666)[0-8][0-9]{2}-(?!00)[0-9]{2}-(?!0000)[0-9]{4}$')]],
    });
    this.w4Form = buildW4Form(this.fb);
  }

  get isW2(): boolean {
    return this.info()?.workerType === 'EMPLOYEE_W2';
  }

  ngOnInit(): void {
    // Leemos el token de la URL (ej: ?token=xyz...)
    this.route.queryParamMap.subscribe(params => {
      this.registrationToken = params.get('token');
      if (!this.registrationToken) {
        this.errorMessage.set('Registration token not found or invalid.');
        return;
      }
      this.authService.getRegistrationInfo(this.registrationToken).subscribe({
        next: info => this.info.set(info),
        error: err => this.errorMessage.set(err.error?.message || 'This registration link is not valid or has expired. Ask your employer to send a new invitation.')
      });
    });
  }

  onSubmit(): void {
    if (!this.registrationToken || this.isSubmitting()) {
      return;
    }

    let formData;
    if (this.isW2) {
      if (this.w2Password.invalid || this.w4Form.invalid) {
        this.w2Password.markAsTouched();
        this.w4Form.markAllAsTouched();
        return;
      }
      formData = {
        token: this.registrationToken,
        password: this.w2Password.value,
        w4: w4FromForm(this.w4Form)
      };
    } else {
      if (this.registrationForm.invalid) {
        return;
      }
      formData = {
        token: this.registrationToken,
        ...this.registrationForm.value
      };
    }

    this.errorMessage.set(null);
    this.isSubmitting.set(true);
    this.authService.completeRegistration(formData).subscribe({
      error: (err) => {
        this.isSubmitting.set(false);
        const body = err.error;
        const validationMessage = body && typeof body === 'object'
          ? Object.values(body).find(value => typeof value === 'string')
          : null;
        this.errorMessage.set(body?.message || validationMessage || 'An error occurred while completing registration.');
      }
    });
  }

  formatSsn(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 9);
    let formatted = digits;
    if (digits.length > 5) {
      formatted = `${digits.slice(0, 3)}-${digits.slice(3, 5)}-${digits.slice(5)}`;
    } else if (digits.length > 3) {
      formatted = `${digits.slice(0, 3)}-${digits.slice(3)}`;
    }
    input.value = formatted;
    this.registrationForm.get('ssn')?.setValue(formatted, { emitEvent: false });
  }
}
