import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ApiResponse,
  LoginRequest,
  JwtResponse,
  RegisterRequest,
  OtpRequest,
  TargetRequest,
  ResetPasswordRequest
} from '../models/auth.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/auth`;

  private persistTokens(response: ApiResponse<JwtResponse>): void {
    if (response.success && response.data) {
      if (response.data.accessToken) {
        localStorage.setItem('access_token', response.data.accessToken);
      }
      if (response.data.refreshToken) {
        localStorage.setItem('refresh_token', response.data.refreshToken);
      }
    }
  }

  login(request: LoginRequest): Observable<ApiResponse<JwtResponse>> {
    return this.http.post<ApiResponse<JwtResponse>>(`${this.API_URL}/login`, request).pipe(
      tap(response => this.persistTokens(response))
    );
  }

  demoLogin(): Observable<ApiResponse<JwtResponse>> {
    return this.http.post<ApiResponse<JwtResponse>>(`${this.API_URL}/demo-login`, {}).pipe(
      tap(response => this.persistTokens(response))
    );
  }

  isLoggedIn(): boolean {
    return !!localStorage.getItem('access_token');
  }

  register(request: RegisterRequest): Observable<ApiResponse<string>> {
    return this.http.post<ApiResponse<string>>(`${this.API_URL}/register`, request);
  }

  verifyOtp(request: OtpRequest): Observable<ApiResponse<any>> {
    return this.http.post<ApiResponse<any>>(`${this.API_URL}/verify-otp`, request).pipe(
      tap(response => {
        if (response.success) {
          localStorage.setItem('user_active', 'true');
          if (response.data?.accessToken) {
            localStorage.setItem('access_token', response.data.accessToken);
          }
        }
      })
    );
  }

  forgotPassword(request: TargetRequest): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.API_URL}/forgot-password`, request);
  }

  resetPassword(request: ResetPasswordRequest): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${this.API_URL}/reset-password`, request);
  }
}