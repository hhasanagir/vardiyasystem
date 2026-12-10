/**
 * Faz 3 — pure presentation helpers for the capacity / KPI panel.
 *
 * These functions only format or classify the numbers returned by the
 * authoritative `GET /schedules-ddd/:id/capacity` report. They never compute
 * coverage, capacity or competency themselves.
 */

export type CapacityTone = 'low' | 'mid' | 'high' | 'unknown';

const TIER_LABELS: Record<string, string> = {
  technician: 'Teknisyen',
  assistant_technician: 'Yardımcı Teknisyen',
  supervisor: 'Süpervizör',
};

const TIER_ORDER: Record<string, number> = {
  technician: 0,
  assistant_technician: 1,
  supervisor: 2,
};

export function tierLabel(personnelType: string): string {
  return TIER_LABELS[personnelType] ?? personnelType;
}

export function tierRank(personnelType: string): number {
  return TIER_ORDER[personnelType] ?? 99;
}

/** Coverage % tone: on-target (≥90), partial (≥60), gap (<60). */
export function coverageTone(percent: number): CapacityTone {
  if (!Number.isFinite(percent)) return 'unknown';
  if (percent >= 90) return 'high';
  if (percent >= 60) return 'mid';
  return 'low';
}

/** Utilisation tone: balanced (<80), near-limit (≥80). Unknown when no capacity. */
export function utilizationTone(percent: number | null): CapacityTone {
  if (percent === null || !Number.isFinite(percent)) return 'unknown';
  if (percent >= 90) return 'high';
  if (percent >= 60) return 'mid';
  return 'low';
}

/**
 * How many more people must hold a skill before every requiring device is
 * covered. Zero means the requirement is met; positive is a real gap.
 */
export function competencyGap(requiredByDeviceCount: number, holders: number): number {
  return Math.max(requiredByDeviceCount - holders, 0);
}

export type CompetencyTone = 'ok' | 'warn' | 'critical';

export function competencyTone(
  requiredByDeviceCount: number,
  holders: number,
): CompetencyTone {
  if (requiredByDeviceCount <= 0) return 'ok';
  if (holders <= 0) return 'critical';
  if (holders < requiredByDeviceCount) return 'warn';
  return 'ok';
}

/** Compact hours label, e.g. 400 → "400 sa", 12.5 → "12,5 sa". */
export function formatHours(hours: number): string {
  if (!Number.isFinite(hours)) return '—';
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded.toString().replace('.', ',')} sa`;
}

/** Width for a 0–100 progress bar, clamped so the DOM never overflows. */
export function barWidth(percent: number | null): string {
  if (percent === null || !Number.isFinite(percent)) return '0%';
  return `${Math.max(0, Math.min(100, Math.round(percent)))}%`;
}

export function personnelStatusLabel(hasCompetencyData: boolean): string {
  return hasCompetencyData ? 'Yetkinlik var' : 'Yetkinlik yok';
}
