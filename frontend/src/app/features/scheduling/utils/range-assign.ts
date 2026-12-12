import type { AssignmentDTO, Schedule } from '../models';
import { buildQuickAssignPayload, type QuickAssignCell } from './quick-assign';

/**
 * A person selected for a range assignment. Mirrors the identity fields the
 * quick-assign cell already carries so both flows build the same payload.
 */
export interface RangeAssignPerson {
  personnelId: string;
  personnelName: string;
  personnelType: string;
  groupId: string | null;
}

export interface RangeAssignRequest {
  schedule: Pick<Schedule, 'unitId' | 'year' | 'month'>;
  person: RangeAssignPerson;
  startDate: string;
  endDate: string;
  shiftType: string;
  /** Approved leave dates for the person; those days are never written. */
  leaveDates?: ReadonlySet<string>;
}

export interface RangeAssignPlan {
  /** Every calendar date in the requested range, in order. */
  dates: string[];
  /** Dates that will receive a new assignment. */
  assignDates: string[];
  /** Dates the person already has an assignment on, so the write is skipped. */
  skippedDates: string[];
  /** Dates the person is on approved leave, so the write is skipped. */
  leaveDates: string[];
  /** Payloads for `assignDates`, ready for the sequential add command. */
  payloads: Array<Omit<AssignmentDTO, 'id' | 'scheduleId'>>;
  /** Set when the requested range cannot be used; payloads stay empty. */
  invalidReason: string | null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function parseIsoDate(value: string): { year: number; month: number; day: number } | null {
  if (!ISO_DATE.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return null;
  return { year, month, day };
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Inclusive list of ISO dates between two valid ISO dates; empty when invalid. */
export function enumerateDates(startDate: string, endDate: string): string[] {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (!start || !end) return [];

  const startUtc = Date.UTC(start.year, start.month - 1, start.day);
  const endUtc = Date.UTC(end.year, end.month - 1, end.day);
  if (startUtc > endUtc) return [];

  const dates: string[] = [];
  for (let time = startUtc; time <= endUtc; time += 86_400_000) {
    const cursor = new Date(time);
    dates.push(toIsoDate(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, cursor.getUTCDate()));
  }
  return dates;
}

/** Last ISO date of a schedule period (month is 1-based). */
export function lastDateOfMonth(year: number, month: number): string {
  const lastDay = new Date(year, month, 0).getDate();
  return toIsoDate(year, month, lastDay);
}

function occupiedDatesForPerson(
  assignments: readonly AssignmentDTO[],
  personnelId: string,
): Set<string> {
  const occupied = new Set<string>();
  for (const assignment of assignments) {
    if (assignment.personnelId === personnelId) occupied.add(assignment.date);
  }
  return occupied;
}

/**
 * Builds the preview for a range assignment. A date the person already has any
 * assignment on is skipped instead of overwriting or duplicating it, so the
 * preview can tell the supervisor exactly how many writes will happen.
 */
export function buildRangeAssignPlan(
  request: RangeAssignRequest,
  assignments: readonly AssignmentDTO[],
): RangeAssignPlan {
  const empty: RangeAssignPlan = {
    dates: [],
    assignDates: [],
    skippedDates: [],
    leaveDates: [],
    payloads: [],
    invalidReason: null,
  };

  const start = parseIsoDate(request.startDate);
  const end = parseIsoDate(request.endDate);
  if (!start || !end) {
    return { ...empty, invalidReason: 'Geçerli bir başlangıç ve bitiş tarihi seçin.' };
  }

  const dates = enumerateDates(request.startDate, request.endDate);
  if (dates.length === 0) {
    return { ...empty, invalidReason: 'Bitiş tarihi başlangıç tarihinden önce olamaz.' };
  }

  const periodStart = toIsoDate(request.schedule.year, request.schedule.month, 1);
  const periodEnd = lastDateOfMonth(request.schedule.year, request.schedule.month);
  if (dates[0] < periodStart || dates[dates.length - 1] > periodEnd) {
    return {
      ...empty,
      dates,
      invalidReason: 'Aralık plan döneminin dışına çıkıyor. Tarihleri plan ayı içinde seçin.',
    };
  }

  const occupied = occupiedDatesForPerson(assignments, request.person.personnelId);
  const assignDates: string[] = [];
  const skippedDates: string[] = [];
  const leaveDates: string[] = [];
  const payloads: RangeAssignPlan['payloads'] = [];

  for (const date of dates) {
    if (occupied.has(date)) {
      skippedDates.push(date);
      continue;
    }
    if (request.leaveDates?.has(date)) {
      leaveDates.push(date);
      continue;
    }
    assignDates.push(date);
    payloads.push(buildQuickAssignPayload({
      schedule: request.schedule,
      cell: toQuickAssignCell(request.person, date),
      shiftType: request.shiftType,
    }));
  }

  return { dates, assignDates, skippedDates, leaveDates, payloads, invalidReason: null };
}

export function toQuickAssignCell(person: RangeAssignPerson, date: string): QuickAssignCell {
  return {
    date,
    personnelId: person.personnelId,
    personnelName: person.personnelName,
    personnelType: person.personnelType,
    groupId: person.groupId,
  };
}

/** Short, user-facing summary of a range preview. */
export function rangeAssignSummary(plan: RangeAssignPlan | null): string {
  if (!plan) return '';
  if (plan.invalidReason) return plan.invalidReason;
  if (plan.dates.length === 0) return 'Aralık seçin.';
  const parts = [`${plan.assignDates.length} gün eklenecek`];
  if (plan.leaveDates.length > 0) {
    parts.push(`${plan.leaveDates.length} gün izinli (atlanacak)`);
  }
  if (plan.skippedDates.length > 0) {
    parts.push(`${plan.skippedDates.length} gün zaten dolu (atlanacak)`);
  }
  return parts.join(' · ');
}
