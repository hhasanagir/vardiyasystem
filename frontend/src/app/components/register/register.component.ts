import { Component, OnDestroy, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { CardModule } from 'primeng/card';
import { SelectModule } from 'primeng/select';
import { AuthService } from '../../services/auth.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Component({
  selector: 'app-register',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, ButtonModule, InputTextModule, CardModule, SelectModule],
  templateUrl: './register.component.html',
  styleUrl: './register.component.scss',
})
export class RegisterComponent implements OnDestroy {
  name = '';
  email = '';
  password = '';
  organizationName = '';
  readonly loading = signal(false);
  readonly error = signal('');
  private destroy$ = new Subject<void>();
  private authService = inject(AuthService);
  private router = inject(Router);

  register(): void {
    this.loading.set(true);
    this.error.set('');

    this.authService.register({
      name: this.name,
      email: this.email,
      password: this.password,
      organizationName: this.organizationName
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigate(['/app/dashboard']);
      },
      error: () => {
        this.error.set('Kayıt başarısız. Lütfen bilgilerinizi kontrol edin.');
        this.loading.set(false);
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  goToLogin(): void {
    this.router.navigate(['/login']);
  }
}