import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { TooltipModule } from 'primeng/tooltip';
import { OnboardingService, OnboardingStep } from '../../services/onboarding.service';

@Component({
  selector: 'app-onboarding',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    ButtonModule,
    CardModule,
    TooltipModule
  ],
  templateUrl: './onboarding.component.html',
  styleUrl: './onboarding.component.scss',
})
export class OnboardingComponent implements OnInit {
  private onboarding = inject(OnboardingService);
  private router = inject(Router);

  currentStep = signal<OnboardingStep>('welcome');
  tooltipVisible = signal(false);
  tooltipText = signal('');
  tooltipX = signal(0);
  tooltipY = signal(0);
  fairnessScore = signal(0);

  steps: OnboardingStep[] = ['welcome', 'generate', 'interact', 'scenario', 'insights', 'cta'];

  ngOnInit() {
    if (this.onboarding.isCompleted()) {
      this.skipToApp();
    }
  }

  startDemo() {
    this.currentStep.set('generate');
    // Onboarding is guest-only; the demo preview must not call authenticated
    // analytics (which caused a 401 and force-logout before reaching step 2).
    this.onboarding.getDemoFairnessScore().subscribe((score) => {
      this.fairnessScore.set(score);
      this.currentStep.set('interact');
    });
  }

  nextStep() {
    const idx = this.steps.indexOf(this.currentStep());
    if (idx < this.steps.length - 1) {
      this.currentStep.set(this.steps[idx + 1]);
    }
  }

  skipToApp() {
    this.onboarding.completeAndStart();
    // Guest onboarding has no authenticated session; go to login directly
    // instead of relying on the non-existent top-level /dashboard wildcard.
    this.router.navigate(['/login']);
  }

  finishOnboarding() {
    this.skipToApp();
  }

  clearDemo() {
    this.onboarding.reset();
    this.currentStep.set('welcome');
  }

  simulateLeave() {
    alert('İzin talebi simüle edildi: Personel A - 3 gün');
  }

  simulateSwap() {
    alert('Değişim talebi simüle edildi: Personel A ↔ Personel B');
  }

  stepIndex(step: OnboardingStep): number {
    return this.steps.indexOf(step);
  }
}