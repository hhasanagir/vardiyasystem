import type { AssignmentDTO, Schedule } from '../models';

/** Triple that identifies the assignment a quick-add just created. */
export interface QuickAssignMatch {
  personnelId: string;
  date: string;
  shiftType: string;
}

export interface QuickAssignUndo {
  scheduleId: string;
  assignmentId: string;
  personnelId: string;
  personnelName: string;
  date: string;
  shiftType: string;
}

/**
 * Locates the assignment the API created. The quick-add panel only opens on an
 * empty cell, so a person/date/shift triple is unique within the schedule.
 */
export function findCreatedAssignment(
  assignments: AssignmentDTO[],
  match: QuickAssignMatch,
): AssignmentDTO | undefined {
  return assignments.find(a =>
    a.personnelId === match.personnelId
    && a.date === match.date
    && a.shiftType === match.shiftType,
  );
}

export function buildUndoTarget(
  schedule: Pick<Schedule, 'id'> & { assignments: AssignmentDTO[] },
  match: QuickAssignMatch,
  personnelName: string,
): QuickAssignUndo | null {
  const created = findCreatedAssignment(schedule.assignments, match);
  if (!created) return null;
  return {
    scheduleId: schedule.id,
    assignmentId: created.id,
    personnelId: created.personnelId,
    personnelName,
    date: created.date,
    shiftType: created.shiftType,
  };
}
