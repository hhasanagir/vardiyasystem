import type { AssignmentDTO } from '../models';
import { resolveQuickAssignShift } from './quick-assign';

/** The mutable assignment fields the bulk bar is allowed to change. */
export type BulkUpdateChanges = Partial<
  Pick<AssignmentDTO, 'deviceId' | 'shiftType' | 'startTime' | 'endTime' | 'kind'>
>;

export interface BulkUpdatePreview {
  /** Assignments that actually differ from the requested change. */
  changed: AssignmentDTO[];
  /** Selected assignments already in the requested state. */
  unchanged: AssignmentDTO[];
  changes: BulkUpdateChanges;
}

/** Resolves the selected ids against the current schedule, preserving order. */
export function resolveBulkTargets(
  assignments: AssignmentDTO[],
  selectedIds: readonly string[],
): AssignmentDTO[] {
  if (selectedIds.length === 0) return [];
  const byId = new Map(assignments.map(a => [a.id, a]));
  const targets: AssignmentDTO[] = [];
  for (const id of selectedIds) {
    const found = byId.get(id);
    if (found) targets.push(found);
  }
  return targets;
}

/**
 * Builds the exact shift change payload for a bulk edit from the same canonical
 * windows quick-add uses, so bulk edits never invent new shift times.
 */
export function buildBulkShiftChanges(shiftType: string): BulkUpdateChanges {
  const shift = resolveQuickAssignShift(shiftType);
  return {
    shiftType: shift.value,
    startTime: shift.startTime,
    endTime: shift.endTime,
  };
}

export function changedFields(
  assignment: AssignmentDTO,
  changes: BulkUpdateChanges,
): (keyof BulkUpdateChanges)[] {
  const fields: (keyof BulkUpdateChanges)[] = [];
  for (const key of Object.keys(changes) as (keyof BulkUpdateChanges)[]) {
    if ((assignment[key] ?? null) !== (changes[key] ?? null)) fields.push(key);
  }
  return fields;
}

/**
 * Dry-run used by the bulk bar to show "N of M will change" and to skip a
 * pointless API round-trip when the selection is already in the target state.
 */
export function buildBulkPreview(
  assignments: AssignmentDTO[],
  selectedIds: readonly string[],
  changes: BulkUpdateChanges,
): BulkUpdatePreview {
  const targets = resolveBulkTargets(assignments, selectedIds);
  const changed: AssignmentDTO[] = [];
  const unchanged: AssignmentDTO[] = [];
  for (const target of targets) {
    if (changedFields(target, changes).length > 0) changed.push(target);
    else unchanged.push(target);
  }
  return { changed, unchanged, changes };
}
