import {
  Component,
  ElementRef,
  ViewChild,
  OnDestroy,
  inject,
  signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators,
  AbstractControl,
  ValidationErrors
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

/* ---------------------------------------------
  Password Match Validator
----------------------------------------------*/
export function passwordsMatchValidator(
  control: AbstractControl
): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirm = control.get('confirmPassword')?.value;
  if (!confirm) return null;
  return password === confirm ? null : { passwordsMismatch: true };
}

/* ---------------------------------------------
  Optional Mobile Validator (Ignores Empty / Spaces)
----------------------------------------------*/
export function optionalMobileValidator(
  control: AbstractControl
): ValidationErrors | null {
  const mobile = (control.value ?? '').trim();
  if (!mobile) return null;
  return /^\+?[0-9]{10,15}$/.test(mobile) ? null : { pattern: true };
}

/* ---------------------------------------------
  Email Domain Validator (Allows Corporate + Personal, Blocks Throwaway)
----------------------------------------------*/
export function disposableEmailValidator(
  control: AbstractControl
): ValidationErrors | null {
  const email = (control.value ?? '').trim().toLowerCase();
  if (!email) return null;

  const parts = email.split('@');
  if (parts.length !== 2) return null;

  const blockedDomains = [
    'tempmail.com',
    'mailinator.com',
    'guerrillamail.com',
    '10minutemail.com',
    'yopmail.com',
    'throwaway.email'
  ];

  // Kept error key as 'invalidDomain' so existing HTML error checks keep working
  return blockedDomains.includes(parts[1]) ? { invalidDomain: true } : null;
}

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss'
})
export class RegisterComponent implements OnDestroy {

  @ViewChild('tiltCard') tiltCard!: ElementRef<HTMLDivElement>;

  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private redirectTimer?: ReturnType<typeof setTimeout>;

  /* ---------------------------
    Signals
  ---------------------------- */
  isLoading = signal(false);
  showPassword = signal(false);
  errorMessage = signal('');
  successMessage = signal('');
  mouseX = signal(0);
  mouseY = signal(0);
  buttonX = signal(0);
  buttonY = signal(0);
  passwordStrength = signal(0);
  passwordStrengthLabel = signal('');

  stars = Array.from({ length: 20 }, (_, i) => i);
  particles = Array.from({ length: 35 }, (_, i) => i);

  /* ----------------------------
    Form
  ----------------------------- */
  registerForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email, disposableEmailValidator]],
    // Optional & international-friendly (10–15 digits, optional leading +)
    mobile: ['', [optionalMobileValidator]],
    password: ['', [Validators.required, Validators.minLength(8)]],
    confirmPassword: ['', Validators.required]
  }, {
    validators: passwordsMatchValidator
  });

  /* ----------------------------
    Constructor
  ----------------------------- */
  constructor() {
    this.registerForm.controls.password.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(password => this.calculateStrength(password));

    this.registerForm.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.errorMessage()) {
          this.errorMessage.set('');
        }
      });
  }

  ngOnDestroy(): void {
    if (this.redirectTimer) {
      clearTimeout(this.redirectTimer);
    }
  }

  /* ----------------------------
    Toggle Password
  ----------------------------- */
  togglePassword(): void {
    this.showPassword.update(v => !v);
  }

  /* ----------------------------
    Mouse Tilt
  ----------------------------- */
  onMouseMove(event: MouseEvent): void {
    if (!this.tiltCard) return;
    const card = this.tiltCard.nativeElement;
    const rect = card.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    this.mouseX.set(x);
    this.mouseY.set(y);

    const rotateY = ((x / rect.width) - 0.5) * 18;
    const rotateX = -((y / rect.height) - 0.5) * 18;

    card.style.transform = `
      perspective(1200px)
      rotateX(${rotateX}deg)
      rotateY(${rotateY}deg)
      scale(1.02)
    `;
  }

  resetTilt(): void {
    if (!this.tiltCard) return;
    this.tiltCard.nativeElement.style.transform = `
      perspective(1200px)
      rotateX(0deg)
      rotateY(0deg)
      scale(1)
    `;
  }

  /* ----------------------------
    Magnetic Button
  ----------------------------- */
  moveButton(event: MouseEvent): void {
    const button = event.currentTarget as HTMLElement;
    const rect = button.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    this.buttonX.set((x - rect.width / 2) / 7);
    this.buttonY.set((y - rect.height / 2) / 7);
  }

  leaveButton(): void {
    this.buttonX.set(0);
    this.buttonY.set(0);
  }

  /* ----------------------------
    Password Strength
  ----------------------------- */
  calculateStrength(password: string): void {
    let score = 0;
    if (!password) {
      this.passwordStrength.set(0);
      this.passwordStrengthLabel.set('');
      return;
    }

    if (password.length >= 8) score += 25;
    if (/[A-Z]/.test(password)) score += 20;
    if (/[a-z]/.test(password)) score += 20;
    if (/[0-9]/.test(password)) score += 20;
    if (/[^A-Za-z0-9]/.test(password)) score += 15;

    this.passwordStrength.set(score);

    if (score < 40) this.passwordStrengthLabel.set('Weak');
    else if (score < 70) this.passwordStrengthLabel.set('Medium');
    else if (score < 90) this.passwordStrengthLabel.set('Strong');
    else this.passwordStrengthLabel.set('Excellent');
  }

  /* ----------------------------
    Register
  ----------------------------- */
  onSubmit(): void {
    if (this.isLoading()) return;

    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();

      if (this.registerForm.controls.name.invalid) {
        this.errorMessage.set('Please enter your name (at least 2 characters).');
      } else if (this.registerForm.controls.email.hasError('invalidDomain')) {
        this.errorMessage.set('Disposable email addresses are not allowed. Please use a valid work or personal email.');
      } else if (this.registerForm.controls.email.invalid) {
        this.errorMessage.set('Please enter a valid email address.');
      } else if (this.registerForm.controls.mobile.hasError('pattern')) {
        this.errorMessage.set('Please enter a valid 10 to 15-digit phone number.');
      } else if (this.registerForm.controls.password.invalid) {
        this.errorMessage.set('Password must be at least 8 characters long.');
      } else if (this.registerForm.hasError('passwordsMismatch')) {
        this.errorMessage.set('Passwords do not match.');
      } else {
        this.errorMessage.set('Please fill in all required fields.');
      }
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    const { confirmPassword, name, email, mobile, password } = this.registerForm.getRawValue();
    const cleanMobile = mobile.trim();

    const payload = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      ...(cleanMobile ? { mobile: cleanMobile } : {}),
      password
    };

    this.authService.register(payload).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        if (res.success) {
          this.successMessage.set('Account created successfully! Redirecting to login...');
          this.redirectTimer = setTimeout(() => {
            this.router.navigate(['/login'], {
              state: { email: payload.email }
            });
          }, 1500);
        } else {
          this.errorMessage.set(res.message || 'Registration failed.');
        }
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || err?.error?.error || 'Registration failed.');
      }
    });
  }
}