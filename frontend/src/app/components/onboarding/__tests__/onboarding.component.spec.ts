import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { of } from 'rxjs';
import { OnboardingComponent } from '../onboarding.component';
import { OnboardingService } from '../../../services/onboarding.service';

describe('OnboardingComponent', () => {
  let fixture: ComponentFixture<OnboardingComponent>;
  let component: OnboardingComponent;
  let completeMock: ReturnType<typeof vi.fn>;
  let navigateMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    completeMock = vi.fn();
    navigateMock = vi.fn();

    await TestBed.configureTestingModule({
      imports: [OnboardingComponent],
      providers: [
        {
          provide: OnboardingService,
          useValue: {
            isCompleted: () => false,
            getDemoFairnessScore: () => of(85),
            completeAndStart: completeMock,
            reset: vi.fn(),
          },
        },
        { provide: Router, useValue: { navigate: navigateMock } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(OnboardingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('advances the guest demo with the static score', () => {
    component.startDemo();
    fixture.detectChanges();

    expect(component.currentStep()).toBe('interact');
    expect(component.fairnessScore()).toBe(85);
    expect(completeMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('sends guest users to login instead of the missing /dashboard route', () => {
    component.skipToApp();

    expect(completeMock).toHaveBeenCalledOnce();
    expect(navigateMock).toHaveBeenCalledWith(['/login']);
  });
});
