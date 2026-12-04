import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { resolveComponentResources } from '../../../../../../../node_modules/@angular/core/fesm2022/_debug_node-chunk.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { PublishDialogComponent } from '../publish-dialog.component';
import { ScheduleStore } from '../../../store/schedule.store';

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

function build() {
  const store = {
    version: signal(1),
    assignmentCount: signal(0),
    overallScore: signal(0),
    hardViolationCount: signal(0),
    softViolationCount: signal(0),
    setPublishing: vi.fn(),
  };

  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    imports: [PublishDialogComponent],
    providers: [{ provide: ScheduleStore, useValue: store }],
  });

  const fixture = TestBed.createComponent(PublishDialogComponent);
  return { component: fixture.componentInstance, store };
}

type Harness = ReturnType<typeof build>;

describe('PublishDialogComponent — dismissal', () => {
  let h: Harness;

  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const srcDir = resolve(here, '..', '..', '..', '..', '..');
    const byName = new Map<string, string>();
    collectFiles(srcDir, byName);
    try {
      (PublishDialogComponent as unknown as { ɵcmp?: unknown }).ɵcmp;
    } catch {
      /* expected: resources not yet resolved on first def access */
    }
    await resolveComponentResources((url: string) => {
      const filename = url.split('/').pop() ?? url;
      const target = byName.get(filename);
      if (!target) {
        throw new Error(`PublishDialog spec: cannot locate resource file for '${url}' under ${srcDir}`);
      }
      return Promise.resolve(readFileSync(target, 'utf8'));
    });
  });

  beforeEach(() => {
    h = build();
  });

  it('closes and clears publishing state on dismiss', () => {
    h.component.openDialog();
    h.component.publishing.set(true);
    h.store.setPublishing.mockClear();

    h.component.onClose();

    expect(h.component.open()).toBe(false);
    expect(h.component.publishing()).toBe(false);
    expect(h.store.setPublishing).toHaveBeenLastCalledWith(false);
  });

  it('reset closes the dialog after a publish attempt', () => {
    h.component.openDialog();
    h.component.publishing.set(true);

    h.component.reset();

    expect(h.component.open()).toBe(false);
    expect(h.component.publishing()).toBe(false);
    expect(h.store.setPublishing).toHaveBeenLastCalledWith(false);
  });
});
