import { describe, expect, it } from 'vitest';
import type { AssignmentDTO } from '../../models';
import { buildUndoTarget, findCreatedAssignment } from '../quick-assign-undo';

function assignment(overrides: Partial<AssignmentDTO> = {}): AssignmentDTO {
  return {
    id: 'a-1',
    scheduleId: 's-1',
    personnelId: 'p-1',
    personnelName: 'Ayşe Yılmaz',
    deviceId: null,
    deviceCode: null,
    unitId: 'u-1',
    personnelGroupId: null,
    shiftTemplateId: null,
    kind: 'person',
    source: 'manual',
    date: '2026-12-01',
    shiftType: 'day',
    startTime: '08:00',
    endTime: '16:00',
    personnelType: 'technician',
    isConfirmed: false,
    overrideReason: null,
    overriddenBy: null,
    overriddenAt: null,
    ...overrides,
  };
}

describe('findCreatedAssignment', () => {
  it('matches the created assignment by person, date and shift', () => {
    const list = [
      assignment({ id: 'a-1', personnelId: 'p-1', date: '2026-12-01', shiftType: 'day' }),
      assignment({ id: 'a-2', personnelId: 'p-1', date: '2026-12-02', shiftType: 'day' }),
      assignment({ id: 'a-3', personnelId: 'p-2', date: '2026-12-01', shiftType: 'day' }),
      assignment({ id: 'a-4', personnelId: 'p-1', date: '2026-12-01', shiftType: 'night' }),
    ];

    const found = findCreatedAssignment(list, { personnelId: 'p-1', date: '2026-12-01', shiftType: 'day' });
    expect(found?.id).toBe('a-1');
  });

  it('returns undefined when nothing matches', () => {
    const found = findCreatedAssignment([assignment()], {
      personnelId: 'p-9',
      date: '2026-12-01',
      shiftType: 'day',
    });
    expect(found).toBeUndefined();
  });
});

describe('buildUndoTarget', () => {
  it('builds a removable target from the returned schedule', () => {
    const schedule = {
      id: 's-1',
      assignments: [assignment({ id: 'a-7', personnelId: 'p-2', date: '2026-12-05', shiftType: 'evening' })],
    };

    const target = buildUndoTarget(
      schedule,
      { personnelId: 'p-2', date: '2026-12-05', shiftType: 'evening' },
      'Mehmet Kaya',
    );

    expect(target).toEqual({
      scheduleId: 's-1',
      assignmentId: 'a-7',
      personnelId: 'p-2',
      personnelName: 'Mehmet Kaya',
      date: '2026-12-05',
      shiftType: 'evening',
    });
  });

  it('returns null when the assignment is not present', () => {
    const target = buildUndoTarget(
      { id: 's-1', assignments: [] },
      { personnelId: 'p-2', date: '2026-12-05', shiftType: 'evening' },
      'Mehmet Kaya',
    );
    expect(target).toBeNull();
  });
});
