import { TestBed } from '@angular/core/testing';
import { resolveComponentResources } from '../../../../../../../node_modules/@angular/core/fesm2022/_debug_node-chunk.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { of } from 'rxjs';
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { Router } from '@angular/router';
import { ScheduleListComponent } from '../schedule-list.component';
import { ScheduleApiService } from '../../../services/schedule-api.service';
import { ApiService } from '../../../../../core/api/api.service';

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

const UNITS = [
  { id: 'uuid-mr', name: 'MR (Manyetik Rezonans)', code: 'MR' },
  { id: 'uuid-bt', name: 'BT (Bilgisayarlı Tomografi)', code: 'BT' },
];

async function build() {
  const scheduleApi = { list: vi.fn(() => of([])) };
  const coreApi = { get: vi.fn(() => of(UNITS)) };
  const router = { navigate: vi.fn() };

  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [ScheduleListComponent],
    providers: [
      { provide: ScheduleApiService, useValue: scheduleApi },
      { provide: ApiService, useValue: coreApi },
      { provide: Router, useValue: router },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(ScheduleListComponent);
  return { component: fixture.componentInstance, scheduleApi, coreApi, router };
}

type Harness = Awaited<ReturnType<typeof build>>;

describe('ScheduleListComponent — unit labels', () => {
  let h: Harness;

  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const srcDir = resolve(here, '..', '..', '..', '..', '..');
    const byName = new Map<string, string>();
    collectFiles(srcDir, byName);
    try {
      (ScheduleListComponent as unknown as { ɵcmp?: unknown }).ɵcmp;
    } catch {
      /* expected: resources not yet resolved on first def access */
    }
    await resolveComponentResources((url: string) => {
      const filename = url.split('/').pop() ?? url;
      const target = byName.get(filename);
      if (!target) {
        throw new Error(`ScheduleList spec: cannot locate resource file for '${url}' under ${srcDir}`);
      }
      return Promise.resolve(readFileSync(target, 'utf8'));
    });
  });

  beforeEach(async () => {
    h = await build();
  });

  it('resolves a unit UUID to its readable name', () => {
    h.component.ngOnInit();

    expect(h.coreApi.get).toHaveBeenCalledWith('/units', { silent: true });
    expect(h.component.unitLabel('uuid-mr')).toBe('MR (Manyetik Rezonans)');
    expect(h.component.unitLabel('uuid-bt')).toBe('BT (Bilgisayarlı Tomografi)');
  });

  it('keeps the legacy type-code labels and raw id fallback', () => {
    h.component.ngOnInit();

    expect(h.component.unitLabel('mr')).toBe('MR');
    expect(h.component.unitLabel('unknown-id')).toBe('unknown-id');
  });
});
