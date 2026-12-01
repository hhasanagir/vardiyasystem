import { ɵSIGNAL } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { resolveComponentResources } from '../../../../../node_modules/@angular/core/fesm2022/_debug_node-chunk.mjs';
import { readFileSync } from 'node:fs';
import { readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FirevibeSummaryComponent } from '../firevibe-summary.component';
import type { SummaryStats } from '../firevibe-summary.models';

/**
 * Wave 1 extract — the FireVibe summary strip was pulled out of the parent
 * schedule component into a standalone child. It must render every KPI from the
 * summary input unchanged and drive the coverage bar from `coverage`.
 *
 * The Vitest suite runs Angular in JIT mode, which (unlike AOT) does not know
 * about `input()` signal metadata, so a host-template binding cannot be used.
 * We therefore write the value into the input signal node directly — the same
 * node Angular's own `applyValueToInputSignal` writes to — before first render.
 */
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

function renderWithSummary(summary: SummaryStats): ComponentFixture<FirevibeSummaryComponent> {
  const fixture = TestBed.createComponent(FirevibeSummaryComponent);
  const node = (fixture.componentInstance.summary as unknown as Record<symbol, { value: SummaryStats }>)[
    ɵSIGNAL as unknown as symbol
  ];
  node.value = summary;
  fixture.detectChanges();
  return fixture;
}

const SUMMARY: SummaryStats = {
  slots: 120,
  assigned: 90,
  unassigned: 30,
  coverage: 75,
  conflicts: 3,
  leave: 5,
  holiday: 2,
  nightDuties: 18,
  dayShifts: 40,
  eveningShifts: 12,
  overtime: 7,
  report: 4,
};

describe('FirevibeSummaryComponent', () => {
  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const srcDir = resolve(here, '..', '..', '..', '..');
    const byName = new Map<string, string>();
    collectFiles(srcDir, byName);
    try {
      (FirevibeSummaryComponent as unknown as { ɵcmp?: unknown }).ɵcmp;
    } catch {
      /* expected: resources not yet resolved on first def access */
    }
    await resolveComponentResources((url: string) => {
      const filename = url.split('/').pop() ?? url;
      const target = byName.get(filename);
      if (!target) {
        throw new Error(`FirevibeSummary spec: cannot locate resource file for '${url}' under ${srcDir}`);
      }
      return Promise.resolve(readFileSync(target, 'utf8'));
    });
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FirevibeSummaryComponent],
    }).compileComponents();
  });

  function kpiValue(fixture: ComponentFixture<FirevibeSummaryComponent>, selector: string): string {
    const el = fixture.nativeElement.querySelector(`.${selector} .fv-kpi-value`) as HTMLElement | null;
    return el?.textContent?.trim() ?? '';
  }

  it('renders every KPI value from the summary input', () => {
    const fixture = renderWithSummary(SUMMARY);

    expect(kpiValue(fixture, 'fv-kpi-slots')).toBe('120');
    expect(kpiValue(fixture, 'fv-kpi-assigned')).toBe('90');
    expect(kpiValue(fixture, 'fv-kpi-open')).toBe('30');
    expect(kpiValue(fixture, 'fv-kpi-coverage')).toBe('75%');
    expect(kpiValue(fixture, 'fv-kpi-conflict')).toBe('3');
    expect(kpiValue(fixture, 'fv-kpi-leave')).toBe('5');
    expect(kpiValue(fixture, 'fv-kpi-holiday')).toBe('2');
    expect(kpiValue(fixture, 'fv-kpi-night')).toBe('18');
    expect(kpiValue(fixture, 'fv-kpi-overtime')).toBe('7');
    expect(kpiValue(fixture, 'fv-kpi-report')).toBe('4');
  });

  it('drives the coverage bar width from the coverage input', () => {
    const fixture = renderWithSummary(SUMMARY);
    const fill = fixture.nativeElement.querySelector('.fv-coverage-fill') as HTMLElement | null;
    expect(fill).not.toBeNull();
    expect(fill!.style.width).toBe('75%');
  });

  it('keeps the coverage bar in sync with a different coverage value', () => {
    const fixture = renderWithSummary({ ...SUMMARY, coverage: 42 });

    expect(kpiValue(fixture, 'fv-kpi-coverage')).toBe('42%');
    const fill = fixture.nativeElement.querySelector('.fv-coverage-fill') as HTMLElement | null;
    expect(fill!.style.width).toBe('42%');
  });

  it('renders the full shift-type legend', () => {
    const fixture = renderWithSummary(SUMMARY);
    const labels = Array.from(
      fixture.nativeElement.querySelectorAll('.fv-legend-item'),
    ).map((el) => (el as HTMLElement).textContent?.trim() ?? '');

    expect(labels).toEqual([
      'Gündüz',
      'Gece',
      'İkindi',
      'Asistan',
      'İzin',
      'Çakışma',
      'Tatil',
    ]);
  });
});
