import { ComponentFixture, TestBed } from '@angular/core/testing';
import { resolveComponentResources } from '../../../../../node_modules/@angular/core/fesm2022/_debug_node-chunk.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Router } from '@angular/router';
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { of } from 'rxjs';
import { OnboardingComponent } from '../onboarding.component';
import { OnboardingService } from '../../../services/onboarding.service';

function collectFiles(dir: string, map: Map<string, string>): void {
  for (const entry of readdirSync(dir)) {
    const p = resolve(dir, entry);
    if (statSync(p).isDirectory()) {
      collectFiles(p, map);
    } else {
      map.set(entry, p);
    }
  }
}

describe('OnboardingComponent', () => {
  let fixture: ComponentFixture<OnboardingComponent>;
  let component: OnboardingComponent;
  let completeMock: ReturnType<typeof vi.fn>;
  let navigateMock: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const srcDir = resolve(here, '..', '..', '..');
    const byName = new Map<string, string>();
    collectFiles(srcDir, byName);
    try {
      (OnboardingComponent as unknown as { ɵcmp?: unknown }).ɵcmp;
    } catch {
      /* expected: resources not yet resolved on first def access */
    }
    await resolveComponentResources((url: string) => {
      const filename = url.split('/').pop() ?? url;
      const target = byName.get(filename);
      if (!target) {
        throw new Error(`Onboarding spec: cannot locate resource file for '${url}' under ${srcDir}`);
      }
      return Promise.resolve(readFileSync(target, 'utf8'));
    });
  });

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
