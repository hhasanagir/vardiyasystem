import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';

export type OnboardingStep = 'welcome' | 'demo' | 'generate' | 'interact' | 'scenario' | 'insights' | 'cta';

/** Static score used by the guest demo preview; never presented as live analytics. */
export const ONBOARDING_DEMO_FAIRNESS_SCORE = 85;

@Injectable({ providedIn: 'root' })
export class OnboardingService {
  getDemoFairnessScore(): Observable<number> {
    return of(ONBOARDING_DEMO_FAIRNESS_SCORE);
  }

  completeAndStart(): void {
    localStorage.setItem('onboarding_completed', 'true');
  }

  isCompleted(): boolean {
    return localStorage.getItem('onboarding_completed') === 'true';
  }

  reset(): void {
    localStorage.removeItem('onboarding_completed');
  }
}
