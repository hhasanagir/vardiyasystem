import type { ScheduleFilters } from '../models/filter.models';

export type ScheduleViewMode = 'grid' | 'personnel' | 'device' | 'coverage' | 'conflicts' | 'mobile-day';

const VALID_VIEWS: readonly ScheduleViewMode[] = [
  'grid',
  'personnel',
  'device',
  'coverage',
  'conflicts',
  'mobile-day',
];

export interface ScheduleViewState {
  view: ScheduleViewMode;
  filters: ScheduleFilters;
  searchTerm: string;
}

/** Minimal `Storage` surface so the helpers are testable without a DOM. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function viewStateKey(unitId: string, year: number, month: number): string {
  return `vardiya.schedule.view.${unitId}.${year}-${String(month).padStart(2, '0')}`;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function sanitizeFilters(value: unknown): ScheduleFilters {
  const raw = (value ?? {}) as Partial<ScheduleFilters>;
  return {
    personnelIds: toStringArray(raw.personnelIds),
    deviceIds: toStringArray(raw.deviceIds),
    shiftTypes: toStringArray(raw.shiftTypes),
    status: typeof raw.status === 'string' ? raw.status : null,
    hasConflict: raw.hasConflict === true ? true : raw.hasConflict === false ? false : null,
    qualification: typeof raw.qualification === 'string' ? raw.qualification : null,
  };
}

export function parseViewState(raw: string | null | undefined): ScheduleViewState | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const obj = parsed as Record<string, unknown>;
  const view = typeof obj['view'] === 'string' && (VALID_VIEWS as readonly string[]).includes(obj['view'])
    ? (obj['view'] as ScheduleViewMode)
    : 'grid';
  return {
    view,
    filters: sanitizeFilters(obj['filters']),
    searchTerm: typeof obj['searchTerm'] === 'string' ? obj['searchTerm'] : '',
  };
}

export function serializeViewState(state: ScheduleViewState): string {
  return JSON.stringify({
    view: state.view,
    filters: state.filters,
    searchTerm: state.searchTerm,
  });
}

export function loadViewState(storage: KeyValueStore | null | undefined, key: string): ScheduleViewState | null {
  if (!storage) return null;
  try {
    return parseViewState(storage.getItem(key));
  } catch {
    return null;
  }
}

export function saveViewState(storage: KeyValueStore | null | undefined, key: string, state: ScheduleViewState): void {
  if (!storage) return;
  try {
    storage.setItem(key, serializeViewState(state));
  } catch {
    // Private mode / quota exceeded: view state is a convenience, never fatal.
  }
}
