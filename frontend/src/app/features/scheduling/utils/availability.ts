import type { LeaveRequestDTO } from '../models';

export type LeaveDateIndex = Map<string, Map<string, LeaveRequestDTO>>;

export const LEAVE_TYPE_LABELS: Record<string, string> = {
  ANNUAL: 'Yıllık izin',
  SICK: 'Hastalık izni',
  UNPAID: 'Ücretsiz izin',
  MATERNITY: 'Doğum izni',
  PATERNITY: 'Babalık izni',
  COMPASSIONATE: 'Mazeret izni',
};

export function leaveTypeLabel(type: string): string {
  return LEAVE_TYPE_LABELS[type] ?? type;
}

/** Normalises an API date/datetime value to the grid's `YYYY-MM-DD` key. */
export function toDateOnly(value: string | null | undefined): string {
  if (!value) return '';
  return value.slice(0, 10);
}

/**
 * Approved leave wins over pending/rejected requests. A leave is only relevant
 * when it overlaps the visible plan month and (when both sides carry a unit) the
 * schedule's unit.
 */
export function isLeaveVisibleForPeriod(
  leave: LeaveRequestDTO,
  params: { unitId: string; year: number; month: number },
): boolean {
  if (leave.status !== 'APPROVED') return false;
  if (leave.unit && leave.unit !== params.unitId) return false;

  const start = toDateOnly(leave.startDate);
  const end = toDateOnly(leave.endDate);
  if (!start || !end) return false;

  const periodStart = `${params.year}-${String(params.month).padStart(2, '0')}-01`;
  const lastDay = new Date(params.year, params.month, 0).getDate();
  const periodEnd = `${params.year}-${String(params.month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return start <= periodEnd && end >= periodStart;
}

/**
 * Builds `personnelId -> date -> leave` for the visible period. Dates outside
 * the plan month are not expanded, keeping the overlay bounded to the grid.
 */
export function buildLeaveDateIndex(
  leaves: readonly LeaveRequestDTO[],
  params: { unitId: string; year: number; month: number },
): LeaveDateIndex {
  const index: LeaveDateIndex = new Map();
  const periodStart = `${params.year}-${String(params.month).padStart(2, '0')}-01`;
  const lastDay = new Date(params.year, params.month, 0).getDate();
  const periodEnd = `${params.year}-${String(params.month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  for (const leave of leaves) {
    if (!isLeaveVisibleForPeriod(leave, params)) continue;

    const leaveStart = toDateOnly(leave.startDate);
    const leaveEnd = toDateOnly(leave.endDate);
    const start = leaveStart < periodStart ? periodStart : leaveStart;
    const end = leaveEnd > periodEnd ? periodEnd : leaveEnd;
    if (start > end) continue;

    let dates = index.get(leave.personnelId);
    if (!dates) {
      dates = new Map();
      index.set(leave.personnelId, dates);
    }

    const startUtc = Date.UTC(
      Number(start.slice(0, 4)),
      Number(start.slice(5, 7)) - 1,
      Number(start.slice(8, 10)),
    );
    const endUtc = Date.UTC(
      Number(end.slice(0, 4)),
      Number(end.slice(5, 7)) - 1,
      Number(end.slice(8, 10)),
    );
    for (let time = startUtc; time <= endUtc; time += 86_400_000) {
      const cursor = new Date(time);
      const date = `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}-${String(cursor.getUTCDate()).padStart(2, '0')}`;
      dates.set(date, leave);
    }
  }

  return index;
}

/** Count of distinct on-leave person-days in the visible index. */
export function countLeaveDays(index: LeaveDateIndex): number {
  let total = 0;
  for (const dates of index.values()) total += dates.size;
  return total;
}
