import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ONBOARDING_DEMO_FAIRNESS_SCORE, OnboardingService } from '../onboarding.service';

describe('OnboardingService', () => {
  beforeEach(() => localStorage.removeItem('onboarding_completed'));
  afterEach(() => localStorage.removeItem('onboarding_completed'));

  it('returns a static guest demo score without calling live analytics', async () => {
    const service = new OnboardingService();
    await expect(firstValueFrom(service.getDemoFairnessScore())).resolves.toBe(ONBOARDING_DEMO_FAIRNESS_SCORE);
  });

  it('tracks completion state in localStorage', () => {
    const service = new OnboardingService();
    expect(service.isCompleted()).toBe(false);
    service.completeAndStart();
    expect(service.isCompleted()).toBe(true);
    service.reset();
    expect(service.isCompleted()).toBe(false);
  });
});
