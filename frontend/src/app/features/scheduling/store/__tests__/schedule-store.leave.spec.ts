import { describe, expect, it } from 'vitest';
import { ScheduleStore } from '../schedule.store';
import type { LeaveRequestDTO, Schedule } from '../../models';

const schedule: Schedule = {
  id: 's-1',
  unitId: 'unit-1',
  month: 12,
  year: 2026,
  status: 'draft',
  version: 1,
  createdById: null,
  publishedAt: null,
  assignments: [],
  approvalData: null,
};

function leave(overrides: Partial<LeaveRequestDTO> = {}): LeaveRequestDTO {
  return {
    id: 'l-1',
    personnelId: 'p-1',
    personnelName: 'Ayşe Yılmaz',
    unit: 'unit-1',
    type: 'ANNUAL',
    startDate: '2026-12-10',
    endDate: '2026-12-11',
    days: 2,
    reason: '',
    status: 'APPROVED',
    submittedAt: '2026-11-20T08:00:00.000Z',
    ...overrides,
  };
}

describe('ScheduleStore — leave overlay', () => {
  it('exposes person/day leave entries for the loaded schedule period', () => {
    const store = new ScheduleStore();
    store.loadSchedule(schedule);
    store.setLeaveRequests([leave()]);

    expect(store.approvedLeaveIndex().get('p-1')?.get('2026-12-10')?.type).toBe('ANNUAL');
    expect(store.leaveDayCount()).toBe(2);
  });

  it('ignores pending leave and leaves for other units', () => {
    const store = new ScheduleStore();
    store.loadSchedule(schedule);
    store.setLeaveRequests([
      leave({ id: 'l-2', status: 'PENDING' }),
      leave({ id: 'l-3', unit: 'unit-2' }),
    ]);

    expect(store.approvedLeaveIndex().size).toBe(0);
    expect(store.leaveDayCount()).toBe(0);
  });

  it('has no overlay before a schedule is loaded', () => {
    const store = new ScheduleStore();
    store.setLeaveRequests([leave()]);

    expect(store.approvedLeaveIndex().size).toBe(0);
  });

  it('drops the overlay on clearAll so a unit change cannot leak leave', () => {
    const store = new ScheduleStore();
    store.loadSchedule(schedule);
    store.setLeaveRequests([leave()]);

    store.clearAll();

    expect(store.leaveRequests()).toEqual([]);
    expect(store.approvedLeaveIndex().size).toBe(0);
  });
});
