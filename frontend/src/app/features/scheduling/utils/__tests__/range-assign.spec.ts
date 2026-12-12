import { describe, expect, it } from 'vitest';
import type { AssignmentDTO } from '../../models';
import {
  buildRangeAssignPlan,
  enumerateDates,
  lastDateOfMonth,
  rangeAssignSummary,
  toQuickAssignCell,
} from '../range-assign';

const schedule = { unitId: 'unit-1', year: 2026, month: 12 };
const person = {
  personnelId: 'p-1',
  personnelName: 'Ayşe Yılmaz',
  personnelType: 'technician',
  groupId: 'g-1',
};

function assignment(date: string, personnelId = 'p-1'): AssignmentDTO {
  return {
    id: `a-${date}`,
    scheduleId: 's-1',
    personnelId,
    personnelName: personnelId === 'p-1' ? 'Ayşe Yılmaz' : 'Mehmet Kaya',
    deviceId: null,
    unitId: 'unit-1',
    personnelGroupId: 'g-1',
    shiftTemplateId: null,
    kind: 'person',
    source: 'manual',
    date,
    shiftType: 'day',
    startTime: '08:00',
    endTime: '16:00',
    personnelType: 'technician',
    isConfirmed: false,
    overrideReason: null,
    overriddenBy: null,
    overriddenAt: null,
  };
}

describe('range assign date helpers', () => {
  it('enumerates an inclusive range without timezone drift', () => {
    expect(enumerateDates('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('returns no dates for an inverted or malformed range', () => {
    expect(enumerateDates('2026-12-10', '2026-12-01')).toEqual([]);
    expect(enumerateDates('10.12.2026', '2026-12-12')).toEqual([]);
  });

  it('finds the last day of the schedule month', () => {
    expect(lastDateOfMonth(2026, 12)).toBe('2026-12-31');
    expect(lastDateOfMonth(2028, 2)).toBe('2028-02-29');
  });
});

describe('range assign preview', () => {
  it('builds one payload per free day using the canonical shift window', () => {
    const plan = buildRangeAssignPlan({
      schedule,
      person,
      startDate: '2026-12-01',
      endDate: '2026-12-03',
      shiftType: 'night',
    }, []);

    expect(plan.invalidReason).toBeNull();
    expect(plan.assignDates).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(plan.payloads).toHaveLength(3);
    expect(plan.payloads[0]).toMatchObject({
      personnelId: 'p-1',
      personnelName: 'Ayşe Yılmaz',
      unitId: 'unit-1',
      personnelGroupId: 'g-1',
      date: '2026-12-01',
      shiftType: 'night',
      startTime: '00:00',
      endTime: '08:00',
      deviceId: null,
      kind: 'person',
      source: 'manual',
    });
  });

  it('skips dates that already have an assignment for the same person', () => {
    const plan = buildRangeAssignPlan({
      schedule,
      person,
      startDate: '2026-12-01',
      endDate: '2026-12-04',
      shiftType: 'day',
    }, [
      assignment('2026-12-02'),
      // Another person's assignment must not count as occupied.
      assignment('2026-12-03', 'p-2'),
    ]);

    expect(plan.assignDates).toEqual(['2026-12-01', '2026-12-03', '2026-12-04']);
    expect(plan.skippedDates).toEqual(['2026-12-02']);
    expect(plan.payloads).toHaveLength(3);
  });

  it('rejects ranges outside the plan month instead of writing across periods', () => {
    const plan = buildRangeAssignPlan({
      schedule,
      person,
      startDate: '2026-11-29',
      endDate: '2026-12-02',
      shiftType: 'day',
    }, []);

    expect(plan.invalidReason).toContain('plan döneminin dışına');
    expect(plan.payloads).toEqual([]);
    expect(plan.dates).toEqual(['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02']);
  });

  it('rejects an inverted range', () => {
    const plan = buildRangeAssignPlan({
      schedule,
      person,
      startDate: '2026-12-10',
      endDate: '2026-12-01',
      shiftType: 'day',
    }, []);

    expect(plan.invalidReason).toContain('Bitiş tarihi');
    expect(plan.payloads).toEqual([]);
  });

  it('skips approved leave days even when there is no assignment yet', () => {
    const plan = buildRangeAssignPlan({
      schedule,
      person,
      startDate: '2026-12-01',
      endDate: '2026-12-03',
      shiftType: 'day',
      leaveDates: new Set(['2026-12-02']),
    }, []);

    expect(plan.assignDates).toEqual(['2026-12-01', '2026-12-03']);
    expect(plan.leaveDates).toEqual(['2026-12-02']);
    expect(plan.payloads).toHaveLength(2);
    expect(rangeAssignSummary(plan)).toContain('1 gün izinli (atlanacak)');
  });

  it('summarises added and skipped days', () => {
    const plan = buildRangeAssignPlan({
      schedule,
      person,
      startDate: '2026-12-01',
      endDate: '2026-12-03',
      shiftType: 'day',
    }, [assignment('2026-12-02')]);

    expect(rangeAssignSummary(plan)).toBe('2 gün eklenecek · 1 gün zaten dolu (atlanacak)');
    expect(rangeAssignSummary(null)).toBe('');
  });

  it('maps a range person to a quick-assign cell', () => {
    expect(toQuickAssignCell(person, '2026-12-05')).toEqual({
      date: '2026-12-05',
      personnelId: 'p-1',
      personnelName: 'Ayşe Yılmaz',
      personnelType: 'technician',
      groupId: 'g-1',
    });
  });
});
