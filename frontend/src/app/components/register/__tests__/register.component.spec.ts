import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { of, throwError } from 'rxjs';
import { RegisterComponent } from '../register.component';
import { AuthService } from '../../../services/auth.service';

describe('RegisterComponent', () => {
  let fixture: ComponentFixture<RegisterComponent>;
  let registerMock: ReturnType<typeof vi.fn>;
  let navigateMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    registerMock = vi.fn(() => throwError(() => new Error('registration failed')));
    navigateMock = vi.fn();

    await TestBed.configureTestingModule({
      imports: [RegisterComponent],
      providers: [
        { provide: AuthService, useValue: { register: registerMock } },
        { provide: Router, useValue: { navigate: navigateMock } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(RegisterComponent);
    fixture.detectChanges();
  });

  it('shows the error and clears loading when registration fails', async () => {
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(registerMock).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.loading()).toBe(false);
    expect(fixture.componentInstance.error()).toBe('Kayıt başarısız. Lütfen bilgilerinizi kontrol edin.');
    expect(fixture.nativeElement.textContent).toContain('Kayıt başarısız');
  });

  it('navigates to the dashboard after a successful registration', async () => {
    registerMock.mockReturnValue(of({ accessToken: 'token', refreshToken: 'refresh', user: {} }));
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    button.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.loading()).toBe(false);
    expect(navigateMock).toHaveBeenCalledWith(['/app/dashboard']);
  });
});
