import { describe, expect, it } from 'vitest';
import type { AssignmentDTO, RosterMember } from '../../models';
import { buildGridRows, countEmptySlots, getDaysInMonth } from '../grid-utils';

function assignment(overrides: Partial<AssignmentDTO> = {}): AssignmentDTO {
  return {
    id: 'a-1',
    scheduleId: 's-1',
    personnelId: 'p-1',
    personnelName: 'Ayşe',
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

function person(overrides: Partial<RosterMember> = {}): RosterMember {
  return {
    id: 'p-1',
    name: 'Ayşe',
    role: 'technician',
    groupId: null,
    ...overrides,
  };
}

describe('buildGridRows — roster seeding', () => {
  it('renders a row for a rostered person with no assignments', () => {
    const rows = buildGridRows([], new Map(), new Map(), [person()]);

    expect(rows).toHaveLength(1);
    expect(rows[0].personnelId).toBe('p-1');
    expect(rows[0].personnelName).toBe('Ayşe');
    expect(rows[0].personnelType).toBe('technician');
    expect(rows[0].assignments.size).toBe(0);
  });

  it('merges assignments into the existing roster row instead of duplicating it', () => {
    const rows = buildGridRows(
      [assignment()],
      new Map(),
      new Map(),
      [person()],
    );

    expect(rows).toHaveLength(1);
    expect(rows[0].assignments.get('2026-12-01-day')?.id).toBe('a-1');
  });

  it('keeps a person who is only known through an assignment', () => {
    const rows = buildGridRows(
      [assignment({ personnelId: 'p-retired', personnelName: 'Eski Personel' })],
      new Map(),
      new Map(),
      [person()],
    );

    expect(rows.map(r => r.personnelId)).toContain('p-retired');
  });

  it('sorts roster and assignment rows together by Turkish name order', () => {
    const rows = buildGridRows(
      [assignment({ personnelId: 'p-3', personnelName: 'Zeynep' })],
      new Map(),
      new Map(),
      [
        person({ id: 'p-1', name: 'Ayşe' }),
        person({ id: 'p-2', name: 'Mehmet' }),
      ],
    );

    expect(rows.map(r => r.personnelName)).toEqual(['Ayşe', 'Mehmet', 'Zeynep']);
  });

  it('carries the roster group onto the row so quick-add can send it', () => {
    const rows = buildGridRows(
      [],
      new Map(),
      new Map([['g-1', 'Tekniker']]),
      [person({ groupId: 'g-1' })],
    );

    expect(rows[0].groupId).toBe('g-1');
    expect(rows[0].groupName).toBe('Tekniker');
  });
});

describe('countEmptySlots', () => {
  it('counts every unassigned person-day in the visible month', () => {
    const days = getDaysInMonth(2026, 2);
    const rows = buildGridRows(
      [
        assignment({ id: 'a-1', date: '2026-02-01' }),
        assignment({ id: 'a-2', date: '2026-02-02' }),
      ],
      new Map(),
      new Map(),
      [person()],
    );

    expect(countEmptySlots(rows, days)).toBe(days.length - 2);
  });

  it('counts all days for a rostered person with no assignments', () => {
    const days = getDaysInMonth(2026, 2);
    const rows = buildGridRows([], new Map(), new Map(), [person()]);

    expect(countEmptySlots(rows, days)).toBe(days.length);
  });

  it('is zero when every visible cell is filled', () => {
    const days = getDaysInMonth(2026, 2);
    const assignments = days.map((day, index) => assignment({ id: `a-${index}`, date: day.date }));
    const rows = buildGridRows(assignments, new Map(), new Map(), [person()]);

    expect(countEmptySlots(rows, days)).toBe(0);
  });

  it('returns zero for an empty grid', () => {
    expect(countEmptySlots([], getDaysInMonth(2026, 2))).toBe(0);
  });
});
