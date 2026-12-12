import type { AssignmentDTO } from '../models';

export interface AssignmentMoveTarget {
  personnelId: string;
  personnelName: string;
  personnelType: string;
  groupId: string | null;
  date: string;
}

export function isSameGridCell(assignment: AssignmentDTO, target: AssignmentMoveTarget): boolean {
  return assignment.personnelId === target.personnelId && assignment.date === target.date;
}

/** Finds a person/day occupant regardless of shift so a move never doubles up. */
export function findAssignmentAt(
  assignments: readonly AssignmentDTO[],
  target: Pick<AssignmentMoveTarget, 'personnelId' | 'date'>,
): AssignmentDTO | undefined {
  return assignments.find(a => a.personnelId === target.personnelId && a.date === target.date);
}

/**
 * The DDD update endpoint cannot change `personnelId` or `date` (the aggregate
 * only merges device/shift/time fields), so a grid move is modelled as
 * create-at-target followed by delete-at-source. The create keeps the device,
 * shift window and kind; the target row supplies identity and grouping. The
 * moved row starts unconfirmed so the new placement is re-checked.
 */
export function buildMovePayload(
  assignment: AssignmentDTO,
  target: AssignmentMoveTarget,
): Omit<AssignmentDTO, 'id' | 'scheduleId'> {
  return {
    personnelId: target.personnelId,
    personnelName: target.personnelName,
    deviceId: assignment.deviceId,
    unitId: assignment.unitId,
    personnelGroupId: target.groupId,
    shiftTemplateId: assignment.shiftTemplateId,
    kind: assignment.kind,
    source: 'manual',
    date: target.date,
    shiftType: assignment.shiftType,
    startTime: assignment.startTime,
    endTime: assignment.endTime,
    personnelType: target.personnelType || assignment.personnelType,
    isConfirmed: false,
    overrideReason: null,
    overriddenBy: null,
    overriddenAt: null,
  };
}

export function moveSummary(
  assignment: AssignmentDTO,
  target: AssignmentMoveTarget,
): string {
  return `${assignment.personnelName ?? assignment.personnelId} ${assignment.date} → ${target.personnelName} ${target.date}`;
}
