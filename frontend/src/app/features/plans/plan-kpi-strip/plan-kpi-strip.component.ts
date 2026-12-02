import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { UnitPlanConfig } from '../plan-page.models';

export interface KpiEntry {
  value: number;
  label: string;
  formatted: string;
}

/**
 * Compact KPI strip shown above the plan grid. Pure presentation: the parent
 * computes the metrics and their tooltip breakdown, this component only renders
 * them with the unit's accent colour and legend.
 */
@Component({
  selector: 'app-plan-kpi-strip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './plan-kpi-strip.component.html',
  styleUrl: './plan-kpi-strip.component.scss',
})
export class PlanKpiStripComponent {
  readonly config = input.required<UnitPlanConfig>();
  readonly kpis = input.required<Record<string, KpiEntry>>();
  readonly breakdown = input.required<Map<string, string[]>>();
}
