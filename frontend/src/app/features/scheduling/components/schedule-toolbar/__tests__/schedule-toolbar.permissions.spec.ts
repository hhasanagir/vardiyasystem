import { ComponentFixture, TestBed } from '@angular/core/testing';
import { resolveComponentResources } from '../../../../../../../node_modules/@angular/core/fesm2022/_debug_node-chunk.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll } from 'vitest';
import { ScheduleToolbarComponent } from '../schedule-toolbar.component';
import type { ScheduleStatus } from '../../../models';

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

async function build(status: ScheduleStatus, inputs: Partial<ScheduleToolbarComponent> = {}) {
  await TestBed.configureTestingModule({
    imports: [ScheduleToolbarComponent],
  }).compileComponents();

  const fixture: ComponentFixture<ScheduleToolbarComponent> = TestBed.createComponent(ScheduleToolbarComponent);
  Object.assign(fixture.componentInstance, { status, ...inputs });
  fixture.detectChanges();
  return fixture;
}

function button(fixture: ComponentFixture<ScheduleToolbarComponent>, selector: string): HTMLButtonElement | null {
  return fixture.nativeElement.querySelector(selector);
}

describe('ScheduleToolbarComponent — permission gating', () => {
  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const srcDir = resolve(here, '..', '..', '..', '..', '..');
    const byName = new Map<string, string>();
    collectFiles(srcDir, byName);
    try {
      (ScheduleToolbarComponent as unknown as { ɵcmp?: unknown }).ɵcmp;
    } catch {
      /* expected: resources not yet resolved on first def access */
    }
    await resolveComponentResources((url: string) => {
      const filename = url.split('/').pop() ?? url;
      const target = byName.get(filename);
      if (!target) {
        throw new Error(`ScheduleToolbar spec: cannot locate resource file for '${url}' under ${srcDir}`);
      }
      return Promise.resolve(readFileSync(target, 'utf8'));
    });
  });

  it('hides generate and validate when the actor lacks those permissions', async () => {
    const fixture = await build('draft', { canGenerate: false, canValidate: false });

    expect(button(fixture, '.btn-generate')).toBeNull();
    expect(button(fixture, '.btn-validate')).toBeNull();
    expect(button(fixture, '.btn-refresh')).not.toBeNull();
  });

  it('keeps validate visible for a permitted actor', async () => {
    const fixture = await build('draft', { canGenerate: false, canValidate: true });

    expect(button(fixture, '.btn-validate')).not.toBeNull();
  });

  it('offers submit-for-review from draft when the actor may submit', async () => {
    const fixture = await build('draft', { canSubmit: true });

    expect(button(fixture, '.btn-review')).not.toBeNull();
  });

  it('hides submit-for-review from draft without schedule.submit', async () => {
    const fixture = await build('draft', { canSubmit: false });

    expect(button(fixture, '.btn-review')).toBeNull();
  });

  it('gates review actions independently', async () => {
    const fixture = await build('under_review', { canApprove: true, canReject: false });

    expect(button(fixture, '.btn-approve')).not.toBeNull();
    expect(button(fixture, '.btn-reject')).toBeNull();
  });

  it('hides publish without schedule.publish', async () => {
    const fixture = await build('approved', { canPublish: false });

    expect(button(fixture, '.btn-publish')).toBeNull();
  });
});
