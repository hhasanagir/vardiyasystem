import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { resolveComponentResources } from '../../../../../../../node_modules/@angular/core/fesm2022/_debug_node-chunk.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { of } from 'rxjs';
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { GenerateDialogComponent } from '../generate-dialog.component';
import { ScheduleStore } from '../../../store/schedule.store';
import { ScheduleCommandService } from '../../../services/schedule-command.service';
import { ScheduleService } from '../../../../../services/schedule.service';
import { RbacService } from '../../../../../services/rbac.service';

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

const VALIDATION = {
  hardViolations: { total: 2 },
  softViolations: { total: 1 },
  score: { overall: 88 },
};

interface ScheduleState {
  id: string;
  unitId: string;
  month: number;
  year: number;
  version: number;
}

async function build(unitType: string | null = 'mr', assignments: unknown[] = [{ personnelId: 'p1' }]) {
  const store = {
    schedule: signal<ScheduleState>({ id: 's-1', unitId: 'unit-uuid-1', month: 11, year: 2026, version: 3 }),
    assignmentCount: signal(0),
    setGenerating: vi.fn(),
    loadSchedule: vi.fn(),
  };
  const cmd = {
    loadSchedule: vi.fn(() => of({ id: 's-1' })),
    validate: vi.fn(() => of(VALIDATION)),
  };
  const scheduleService = {
    generateSchedule: vi.fn(() => of({ assignments })),
    applyGeneratedSchedule: vi.fn(() => of({ created: assignments.length })),
  };
  const rbac = { resolveUnitTypeById: vi.fn(async () => unitType ?? undefined) };

  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [GenerateDialogComponent],
    providers: [
      { provide: ScheduleStore, useValue: store },
      { provide: ScheduleCommandService, useValue: cmd },
      { provide: ScheduleService, useValue: scheduleService },
      { provide: RbacService, useValue: rbac },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(GenerateDialogComponent);
  return { component: fixture.componentInstance, store, cmd, scheduleService, rbac };
}

type Harness = Awaited<ReturnType<typeof build>>;

describe('GenerateDialogComponent — real generation flow (P1-A2)', () => {
  let h: Harness;

  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const srcDir = resolve(here, '..', '..', '..', '..', '..');
    const byName = new Map<string, string>();
    collectFiles(srcDir, byName);
    try {
      (GenerateDialogComponent as unknown as { ɵcmp?: unknown }).ɵcmp;
    } catch {
      /* expected: resources not yet resolved on first def access */
    }
    await resolveComponentResources((url: string) => {
      const filename = url.split('/').pop() ?? url;
      const target = byName.get(filename);
      if (!target) {
        throw new Error(`GenerateDialog spec: cannot locate resource file for '${url}' under ${srcDir}`);
      }
      return Promise.resolve(readFileSync(target, 'utf8'));
    });
  });

  beforeEach(async () => {
    h = await build();
  });

  it('runs generate → apply → reload → validate and reports real server numbers', async () => {
    h.store.assignmentCount.set(7);

    await h.component.onGenerate();

    expect(h.rbac.resolveUnitTypeById).toHaveBeenCalledWith('unit-uuid-1');
    expect(h.scheduleService.generateSchedule).toHaveBeenCalledWith(expect.objectContaining({
      unitType: 'mr', month: 11, year: 2026, minRestHours: 11, maxConsecutiveDays: 6,
    }));
    expect(h.scheduleService.applyGeneratedSchedule).toHaveBeenCalledWith(
      's-1', [{ personnelId: 'p1' }], 3,
    );
    expect(h.cmd.loadSchedule).toHaveBeenCalledWith('s-1');
    expect(h.cmd.validate).toHaveBeenCalledWith('s-1');

    expect(h.component.resultAssignments()).toBe(7);
    expect(h.component.resultViolations()).toBe(2);
    expect(h.component.resultWarnings()).toBe(1);
    expect(h.component.resultScore()).toBe(88);
    expect(h.component.resultTime()).toBeGreaterThanOrEqual(0);
    expect(h.component.resultAlgorithm()).toBe('genetik optimizasyon');
    expect(h.component.resultMode()).toBe(true);
    expect(h.component.generating()).toBe(false);
  });

  it('fails closed and does not call the API when the unit type is unresolved', async () => {
    const blocked = await build(null);

    await blocked.component.onGenerate();

    expect(blocked.scheduleService.generateSchedule).not.toHaveBeenCalled();
    expect(blocked.scheduleService.applyGeneratedSchedule).not.toHaveBeenCalled();
    expect(blocked.component.error()).toContain('birim tipi çözümlenemedi');
    expect(blocked.component.resultMode()).toBe(false);
  });

  it('does not apply anything when generation returns no assignments', async () => {
    const empty = await build('mr', []);

    await empty.component.onGenerate();

    expect(empty.scheduleService.generateSchedule).toHaveBeenCalled();
    expect(empty.scheduleService.applyGeneratedSchedule).not.toHaveBeenCalled();
    expect(empty.cmd.validate).not.toHaveBeenCalled();
    expect(empty.component.resultMode()).toBe(false);
  });

  it('closes the dialog and clears transient state on dismiss', () => {
    h.component.open.set(true);
    h.component.resultMode.set(true);
    h.component.error.set('boom');

    h.component.onClose();

    expect(h.component.open()).toBe(false);
    expect(h.component.resultMode()).toBe(false);
    expect(h.component.error()).toBeNull();
    expect(h.store.setGenerating).toHaveBeenLastCalledWith(false);
  });

  it('uses measured elapsed time instead of a synthetic random duration', async () => {
    const fresh = await build();
    const clock = [1_000, 3_600];
    vi.spyOn(Date, 'now').mockImplementation(() => clock.shift() ?? 3_600);
    try {
      await fresh.component.onGenerate();
      expect(fresh.component.resultTime()).toBe(2.6);
    } finally {
      vi.restoreAllMocks();
    }
  });
});
