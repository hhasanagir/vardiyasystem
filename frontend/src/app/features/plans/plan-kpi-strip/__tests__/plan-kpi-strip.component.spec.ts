import { ɵSIGNAL } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { resolveComponentResources } from '../../../../../../node_modules/@angular/core/fesm2022/_debug_node-chunk.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PlanKpiStripComponent, type KpiEntry } from '../plan-kpi-strip.component';
import type { UnitPlanConfig } from '../../plan-page.models';

/**
 * Wave 4 extract — the plan page KPI strip is now its own presentational
 * component. It must render every metric from the parent's computed maps, keep
 * the state colour classes, surface the tooltip breakdown and draw the legend.
 *
 * The Vitest suite runs Angular in JIT mode, which (unlike AOT) does not know
 * about `input()` signal metadata, so a host-template binding cannot be used.
 * We write the values into the input signal nodes directly before first render.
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

type SignalNode<T> = Record<symbol, { value: T }>;

function setInput<T>(input: unknown, value: T): void {
  (input as SignalNode<T>)[ɵSIGNAL as unknown as symbol].value = value;
}

const CONFIG: UnitPlanConfig = {
  accentColor: '#3b82f6',
  metricDefs: [
    { key: 'assigned', label: 'Atanmış', calc: () => 5 },
    { key: 'unassigned', label: 'Atanmamış', calc: () => 2 },
    { key: 'occupancyPct', label: 'Doluluk', calc: () => 65, formatter: (v) => `${v}%` },
    { key: 'fairness', label: 'Adalet Skoru', calc: () => 90, formatter: (v) => `${v}%` },
  ],
  tooltipExtraFields: [],
  legendItems: [
    { label: 'Gündüz', cssClass: 'gunduz-swatch' },
    { label: 'Boş Slot', cssClass: 'bos-swatch' },
  ],
  onboardingHint: '',
  compactLayout: false,
};

const KPIS: Record<string, KpiEntry> = {
  assigned: { value: 5, label: 'Atanmış', formatted: '5' },
  unassigned: { value: 2, label: 'Atanmamış', formatted: '2' },
  occupancyPct: { value: 65, label: 'Doluluk', formatted: '65%' },
  fairness: { value: 90, label: 'Adalet Skoru', formatted: '90%' },
};

function render(
  breakdown: Map<string, string[]> = new Map(),
): ComponentFixture<PlanKpiStripComponent> {
  const fixture = TestBed.createComponent(PlanKpiStripComponent);
  const component = fixture.componentInstance;
  setInput(component.config, CONFIG);
  setInput(component.kpis, KPIS);
  setInput(component.breakdown, breakdown);
  fixture.detectChanges();
  return fixture;
}

function cards(fixture: ComponentFixture<PlanKpiStripComponent>): HTMLElement[] {
  return Array.from(fixture.nativeElement.querySelectorAll('.kpi-card')) as HTMLElement[];
}

describe('PlanKpiStripComponent', () => {
  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const srcDir = resolve(here, '..', '..', '..');
    const byName = new Map<string, string>();
    collectFiles(srcDir, byName);
    try {
      (PlanKpiStripComponent as unknown as { ɵcmp?: unknown }).ɵcmp;
    } catch {
      /* expected: resources not yet resolved on first def access */
    }
    await resolveComponentResources((url: string) => {
      const filename = url.split('/').pop() ?? url;
      const target = byName.get(filename);
      if (!target) {
        throw new Error(`PlanKpiStripComponent spec: cannot locate resource file for '${url}' under ${srcDir}`);
      }
      return Promise.resolve(readFileSync(target, 'utf8'));
    });
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlanKpiStripComponent],
    }).compileComponents();
  });

  it('renders every metric value and label in config order', () => {
    const fixture = render();

    const rendered = cards(fixture).map((card) => ({
      value: card.querySelector('.kpi-value')?.textContent?.trim(),
      label: card.querySelector('.kpi-label')?.textContent?.trim(),
    }));

    expect(rendered).toEqual([
      { value: '5', label: 'Atanmış' },
      { value: '2', label: 'Atanmamış' },
      { value: '65%', label: 'Doluluk' },
      { value: '90%', label: 'Adalet Skoru' },
    ]);
  });

  it('keeps the per-metric state colour classes', () => {
    const fixture = render();
    const [assigned, unassigned, occupancy, fairness] = cards(fixture);

    expect(assigned.classList.contains('accent')).toBe(true);
    expect(unassigned.classList.contains('warn')).toBe(true);
    expect(occupancy.classList.contains('caution')).toBe(true);
    expect(fairness.classList.contains('good')).toBe(true);
  });

  it('shows the breakdown as a joined tooltip and leaves others empty', () => {
    const fixture = render(new Map([['assigned', ['Ali: 3', 'Ayşe: 2']]]));
    const [assigned, unassigned] = cards(fixture);

    expect(assigned.getAttribute('title')).toBe('Ali: 3 | Ayşe: 2');
    expect(unassigned.getAttribute('title')).toBe('');
  });

  it('renders the legend labels with their swatch classes', () => {
    const fixture = render();
    const chips = Array.from(fixture.nativeElement.querySelectorAll('.legend-chip')) as HTMLElement[];

    expect(chips.map((chip) => chip.textContent?.trim())).toEqual(['Gündüz', 'Boş Slot']);
    expect(chips[0].querySelector('.legend-swatch')?.classList.contains('gunduz-swatch')).toBe(true);
    expect(chips[1].querySelector('.legend-swatch')?.classList.contains('bos-swatch')).toBe(true);
  });

  it('drives the accent colour from the unit config', () => {
    const fixture = render();
    const strip = fixture.nativeElement.querySelector('.unit-kpi-strip') as HTMLElement;

    expect(strip.style.getPropertyValue('--unit-accent')).toBe('#3b82f6');
  });
});
