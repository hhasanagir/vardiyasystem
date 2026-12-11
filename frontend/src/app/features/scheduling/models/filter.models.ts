/**
 * Grid filter shape shared by the filter bar, the store and persisted view
 * state. Only `personnelIds`, `deviceIds`, `shiftTypes` and `hasConflict` drive
 * filtering today; the remaining fields are kept so the contract stays stable
 * for future status/qualification filters.
 */
export interface ScheduleFilters {
  personnelIds: string[];
  deviceIds: string[];
  shiftTypes: string[];
  status: string | null;
  hasConflict: boolean | null;
  qualification: string | null;
}

export type ConflictFilterValue = 'conflict' | 'clean';

export interface NormalizedFilters {
  personnelIds: string[];
  deviceIds: string[];
  shiftTypes: string[];
  conflict: ConflictFilterValue | null;
}

export const EMPTY_SCHEDULE_FILTERS: ScheduleFilters = {
  personnelIds: [],
  deviceIds: [],
  shiftTypes: [],
  status: null,
  hasConflict: null,
  qualification: null,
};

export function toConflictFilter(hasConflict: boolean | null | undefined): ConflictFilterValue | null {
  if (hasConflict === true) return 'conflict';
  if (hasConflict === false) return 'clean';
  return null;
}

export function normalizeScheduleFilters(filters: ScheduleFilters | null | undefined): NormalizedFilters {
  const f = filters ?? EMPTY_SCHEDULE_FILTERS;
  return {
    personnelIds: f.personnelIds ?? [],
    deviceIds: f.deviceIds ?? [],
    shiftTypes: f.shiftTypes ?? [],
    conflict: toConflictFilter(f.hasConflict),
  };
}

/** True when the user has an explicit selection (search term is tracked apart). */
export function hasFilterSelection(filters: ScheduleFilters | null | undefined): boolean {
  if (!filters) return false;
  return (filters.personnelIds?.length ?? 0) > 0
    || (filters.deviceIds?.length ?? 0) > 0
    || (filters.shiftTypes?.length ?? 0) > 0
    || filters.hasConflict === true
    || filters.hasConflict === false;
}
