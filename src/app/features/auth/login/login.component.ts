import {
  Component,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  OnInit,
  inject,
  signal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterModule
  ],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss'
})
export class LoginComponent implements OnInit, AfterViewInit, OnDestroy {

  @ViewChild('tiltCard')
  tiltCard!: ElementRef<HTMLDivElement>;

  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  // Replace with your pre-verified ROLE_USER demo account credentials
  private readonly DEMO_CREDENTIALS = {
    username: 'recruiter@demo.com',
    password: 'Recruiter@123'
  };

  // ============================
  // Signals
  // ============================

  isLoading = signal(false);
  showPassword = signal(false);
  errorMessage = signal('');
  successMessage = signal('');
  mouseX = signal(0);
  mouseY = signal(0);

  // ============================
  // Form
  // ============================

  loginForm = this.fb.nonNullable.group({
    username: ['', Validators.required],
    password: [
      '',
      [
        Validators.required,
        Validators.minLength(8)
      ]
    ]
  });

  // ============================
  // 3D Tilt & Timer Variables
  // ============================

  private targetRotateX = 0;
  private targetRotateY = 0;
  private currentRotateX = 0;
  private currentRotateY = 0;
  private animationId = 0;
  private redirectTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    // Clear stale error banner as soon as the user edits the form
    this.loginForm.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.errorMessage()) {
          this.errorMessage.set('');
        }
      });
  }

  // ============================
  // Lifecycle
  // ============================

  ngOnInit(): void {
    // Clear only auth session keys instead of wiping all localStorage
    localStorage.removeItem('user_active');
    localStorage.removeItem('access_token');
    localStorage.removeItem('token');
    localStorage.removeItem('user');

    // Read navigation state passed from RegisterComponent
    const navState = typeof window !== 'undefined'
      ? (window.history.state as { email?: string; demo?: boolean } | null)
      : null;

    if (navState?.email) {
      this.loginForm.controls.username.setValue(navState.email);
    }

    if (navState?.demo) {
      this.loginAsRecruiter();
    }
  }

  ngAfterViewInit(): void {
    this.animateCard();
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.animationId);
    if (this.redirectTimer) {
      clearTimeout(this.redirectTimer);
    }
  }

  // ============================
  // Mouse Tilt
  // ============================

  onMouseMove(event: MouseEvent): void {
    if (!this.tiltCard) return;
    const rect = this.tiltCard.nativeElement.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    this.mouseX.set(x);
    this.mouseY.set(y);

    this.targetRotateY = ((x / rect.width) - 0.5) * 18;
    this.targetRotateX = -((y / rect.height) - 0.5) * 18;
  }

  resetTilt(): void {
    this.targetRotateX = 0;
    this.targetRotateY = 0;
  }

  private animateCard(): void {
    this.currentRotateX += (this.targetRotateX - this.currentRotateX) * 0.08;
    this.currentRotateY += (this.targetRotateY - this.currentRotateY) * 0.08;

    if (this.tiltCard) {
      this.tiltCard.nativeElement.style.transform = `
        perspective(1800px)
        rotateX(${this.currentRotateX}deg)
        rotateY(${this.currentRotateY}deg)
        scale3d(1.02,1.02,1.02)
      `;
    }

    this.animationId = requestAnimationFrame(() => this.animateCard());
  }

  // ============================
  // Password
  // ============================

  togglePassword(): void {
    this.showPassword.update(v => !v);
  }

  // ============================
  // 1-Click Recruiter Demo Login
  // ============================

  loginAsRecruiter(): void {
    if (this.isLoading()) return;

    this.loginForm.setValue({
      username: this.DEMO_CREDENTIALS.username,
      password: this.DEMO_CREDENTIALS.password
    });

    this.onSubmit();
  }

  // ============================
  // Login
  // ============================

  onSubmit(): void {
    if (this.isLoading()) return;

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    const { username, password } = this.loginForm.getRawValue();
    const payload = {
      username: username.trim(),
      password
    };

    this.authService
      .login(payload)
      .subscribe({
        next: (response) => {
          this.isLoading.set(false);

          if (!response.success) {
            this.errorMessage.set(response.message || 'Unable to login.');
            return;
          }

          this.successMessage.set('Welcome back!');

          const roles: string[] = response.data?.roles || [];

          // 1. Save session state & token
          localStorage.setItem('user_active', 'true');
          if (response.data?.accessToken) {
            localStorage.setItem('access_token', response.data.accessToken);
            localStorage.setItem('token', response.data.accessToken);
          }

          // 2. Save user object with roles for roleGuard
          localStorage.setItem('user', JSON.stringify({ roles }));

          // 3. Smoothly redirect based on user role
          this.redirectTimer = setTimeout(() => {
            if (roles.includes('ROLE_ADMIN') || roles.includes('ADMIN')) {
              this.router.navigate(['/admin/dashboard']);
            } else if (roles.includes('ROLE_USER') || roles.includes('USER')) {
              this.router.navigate(['/user/dashboard']);
            } else {
              this.router.navigate(['/']);
            }
          }, 500);
        },
        error: (err) => {
          this.isLoading.set(false);
          const errorMsg = err?.error?.message || err?.error?.error || 'Unable to login.';
          this.errorMessage.set(errorMsg);

          const errorLower = errorMsg.toLowerCase();
          const isDisabledError =
            errorLower.includes('disabled') ||
            errorLower.includes('inactive') ||
            errorLower.includes('not verified');

          if (isDisabledError) {
            this.errorMessage.set('Account not verified. Redirecting to OTP...');
            this.redirectTimer = setTimeout(() => {
              this.router.navigate(['/verify-otp'], {
                state: { email: payload.username }
              });
            }, 1200);
          }
        }
      });
  }
}