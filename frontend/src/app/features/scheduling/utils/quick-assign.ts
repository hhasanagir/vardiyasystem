import type { AssignmentDTO, Schedule } from '../models';
import { classifyHttpError } from '../models';

/** Context carried by an empty grid cell click. */
export interface QuickAssignCell {
  date: string;
  personnelId: string;
  personnelName: string;
  personnelType: string;
  groupId: string | null;
}

export interface QuickAssignShiftOption {
  value: string;
  label: string;
  startTime: string;
  endTime: string;
}

/**
 * Canonical shift windows seeded by the backend (see `seed.service.ts`). Keeping
 * them in one place means the quick-add payload never invents a new window.
 */
export const QUICK_ASSIGN_SHIFTS: readonly QuickAssignShiftOption[] = [
  { value: 'day', label: 'Gündüz 08:00-16:00', startTime: '08:00', endTime: '16:00' },
  { value: 'evening', label: 'Akşam 16:00-00:00', startTime: '16:00', endTime: '00:00' },
  { value: 'night', label: 'Gece 00:00-08:00', startTime: '00:00', endTime: '08:00' },
];

export const DEFAULT_QUICK_ASSIGN_SHIFT = 'day';

export function resolveQuickAssignShift(value: string): QuickAssignShiftOption {
  return QUICK_ASSIGN_SHIFTS.find(s => s.value === value)
    ?? QUICK_ASSIGN_SHIFTS.find(s => s.value === DEFAULT_QUICK_ASSIGN_SHIFT)!;
}

/**
 * Builds the exact `POST /schedules-ddd/:id/assignments` body. `kind: 'person'`
 * keeps the quick-add device-free; a device can be attached later by editing
 * the assignment, which lets validation focus on the personnel rules first.
 */
export function buildQuickAssignPayload(params: {
  schedule: Pick<Schedule, 'unitId'>;
  cell: QuickAssignCell;
  shiftType: string;
}): Omit<AssignmentDTO, 'id' | 'scheduleId'> {
  const shift = resolveQuickAssignShift(params.shiftType);
  return {
    personnelId: params.cell.personnelId,
    personnelName: params.cell.personnelName,
    deviceId: null,
    unitId: params.schedule.unitId,
    personnelGroupId: params.cell.groupId,
    shiftTemplateId: null,
    kind: 'person',
    source: 'manual',
    date: params.cell.date,
    shiftType: shift.value,
    startTime: shift.startTime,
    endTime: shift.endTime,
    personnelType: params.cell.personnelType || 'technician',
    isConfirmed: false,
    overrideReason: null,
    overriddenBy: null,
    overriddenAt: null,
  };
}

/**
 * Turns an API failure into the message shown inside the quick-add panel. A 409
 * from the assignment boundary carries `violations[]`; `classifyHttpError`
 * already promotes the first blocking violation instead of the generic text.
 */
export function toQuickAssignError(err: unknown): string {
  const apiErr = (err ?? {}) as {
    statusCode?: number;
    message?: string;
    violations?: Array<{ message?: string; rule?: string; severity?: string }>;
    hasBlocking?: boolean;
    serverVersion?: number;
    localVersion?: number;
    scheduleId?: string;
  };
  const status = typeof apiErr.statusCode === 'number' ? apiErr.statusCode : 500;
  return classifyHttpError(status, apiErr, 'quick-assign').userMessage;
}
