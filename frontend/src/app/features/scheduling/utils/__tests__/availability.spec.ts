import { describe, expect, it } from 'vitest';
import type { LeaveRequestDTO } from '../../models';
import {
  buildLeaveDateIndex,
  countLeaveDays,
  isLeaveVisibleForPeriod,
  leaveTypeLabel,
  toDateOnly,
} from '../availability';

function leave(overrides: Partial<LeaveRequestDTO> = {}): LeaveRequestDTO {
  return {
    id: 'l-1',
    personnelId: 'p-1',
    personnelName: 'Ayşe Yılmaz',
    unit: 'unit-1',
    type: 'ANNUAL',
    startDate: '2026-12-10',
    endDate: '2026-12-12',
    days: 3,
    reason: 'Yıllık izin',
    status: 'APPROVED',
    submittedAt: '2026-11-20T08:00:00.000Z',
    ...overrides,
  };
}

const period = { unitId: 'unit-1', year: 2026, month: 12 };

describe('leave overlay helpers', () => {
  it('normalises datetime strings to date keys', () => {
    expect(toDateOnly('2026-12-10T00:00:00.000Z')).toBe('2026-12-10');
    expect(toDateOnly(null)).toBe('');
  });

  it('labels known and unknown leave types', () => {
    expect(leaveTypeLabel('ANNUAL')).toBe('Yıllık izin');
    expect(leaveTypeLabel('OTHER')).toBe('OTHER');
  });

  it('only exposes approved leave for the matching unit and month', () => {
    expect(isLeaveVisibleForPeriod(leave(), period)).toBe(true);
    expect(isLeaveVisibleForPeriod(leave({ status: 'PENDING' }), period)).toBe(false);
    expect(isLeaveVisibleForPeriod(leave({ status: 'REJECTED' }), period)).toBe(false);
    expect(isLeaveVisibleForPeriod(leave({ unit: 'unit-2' }), period)).toBe(false);
    expect(isLeaveVisibleForPeriod(leave({
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    }), period)).toBe(false);
  });

  it('expands an approved leave into one entry per day', () => {
    const index = buildLeaveDateIndex([leave()], period);
    const dates = Array.from(index.get('p-1')!.keys());

    expect(dates).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
    expect(index.get('p-1')!.get('2026-12-11')?.type).toBe('ANNUAL');
    expect(countLeaveDays(index)).toBe(3);
  });

  it('clips a leave to the visible month instead of expanding other months', () => {
    const index = buildLeaveDateIndex([
      leave({ startDate: '2026-11-28', endDate: '2026-12-02' }),
    ], period);

    expect(Array.from(index.get('p-1')!.keys())).toEqual([
      '2026-12-01',
      '2026-12-02',
    ]);
    expect(countLeaveDays(index)).toBe(2);
  });

  it('keeps the latest leave when two rows cover the same day', () => {
    const index = buildLeaveDateIndex([
      leave({ id: 'l-1', type: 'ANNUAL' }),
      leave({ id: 'l-2', type: 'SICK', startDate: '2026-12-12', endDate: '2026-12-12' }),
    ], period);

    expect(index.get('p-1')!.get('2026-12-12')?.type).toBe('SICK');
    expect(countLeaveDays(index)).toBe(3);
  });
});
