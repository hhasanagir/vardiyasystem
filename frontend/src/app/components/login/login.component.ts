import { Component, OnDestroy, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { CheckboxModule } from 'primeng/checkbox';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { AuthService } from '../../services/auth.service';
import { BiometricAuthService } from '../../services/biometric-auth.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Component({
  selector: 'app-login',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, 
    FormsModule, 
    ButtonModule, 
    InputTextModule, 
    CheckboxModule,
    ProgressSpinnerModule,
    ToastModule
  ],
  providers: [MessageService],
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent implements OnDestroy {
  email = '';
  password = '';
  rememberMe = false;
  loading = false;
  biometricLoading = false;
  private biometricAuth = inject(BiometricAuthService);
  readonly biometricState = signal(this.biometricAuth.state());
  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private router: Router,
    private messageService: MessageService
  ) {}

  get isFormValid(): boolean {
    return this.email.length > 0 && this.password.length > 0;
  }

  login(): void {
    if (!this.isFormValid) return;

    this.loading = true;
    
    this.authService.login(this.email, this.password).pipe(takeUntil(this.destroy$)).subscribe({
      next: async () => {
        this.loading = false;
        if (this.rememberMe && this.biometricAuth.state().available) {
          const saved = await this.biometricAuth.saveCredentials(this.email, this.password);
          if (saved) {
            this.biometricState.set(this.biometricAuth.state());
          }
        }
        this.router.navigate(['/app/dashboard']);
      },
      error: (err) => {
        this.loading = false;
        this.messageService.add({
          severity: 'error',
          summary: 'Giriş Başarısız',
          detail: err?.message || 'E-posta veya şifre hatalı',
          life: 4000
        });
      }
    });
  }

  async loginWithBiometric(): Promise<void> {
    this.biometricLoading = true;
    const success = await this.biometricAuth.tryBiometricLogin();
    this.biometricLoading = false;
    if (!success) {
      this.messageService.add({
        severity: 'error',
        summary: 'Biometrik Giriş Başarısız',
        detail: 'Kimlik doğrulama yapılamadı. Lütfen e-posta ve şifrenizle giriş yapın.',
        life: 4000
      });
    }
  }

  register(): void {
    this.router.navigate(['/register']);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}