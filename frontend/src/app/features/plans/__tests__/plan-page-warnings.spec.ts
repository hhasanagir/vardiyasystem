import type { ShiftAssignment } from '../../../domain/models';
import { computeHolidayAssignmentWarning, computeValidationWarnings } from '../plan-page-warnings';

/**
 * Wave 3 extract — the plan page validation rules are now pure functions. These
 * tests lock the alert banner contract: same-day double assignment, night→day
 * rest violation, weekly overload and the holiday-assignment hint.
 */
function assignment(
  overrides: Partial<ShiftAssignment> & Pick<ShiftAssignment, 'id' | 'personnelId' | 'date' | 'shiftType'>,
): ShiftAssignment {
  return {
    deviceId: 'dev-1',
    startTime: '08:00',
    endTime: '16:00',
    isConfirmed: false,
    ...overrides,
  };
}

describe('computeValidationWarnings', () => {
  it('returns no warnings for an empty schedule', () => {
    expect(computeValidationWarnings([])).toEqual([]);
  });

  it('flags two shifts for the same person on the same day as a double assignment', () => {
    const warnings = computeValidationWarnings([
      assignment({ id: 'a1', personnelId: 'p1', personnelName: 'Ayşe', date: '2026-05-10', shiftType: 'day' }),
      assignment({
        id: 'a2',
        personnelId: 'p1',
        personnelName: 'Ayşe',
        date: '2026-05-10',
        shiftType: 'evening',
        startTime: '16:00',
      }),
    ]);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      type: 'double',
      severity: 'error',
      date: '2026-05-10',
      alertKey: 'double|p1|2026-05-10',
    });
    expect(warnings[0].message).toContain('Ayşe');
    expect(warnings[0].message).toContain('2 vardiya');
  });

  it('flags a day shift immediately after a night shift', () => {
    const warnings = computeValidationWarnings([
      assignment({
        id: 'night-1',
        personnelId: 'p1',
        personnelName: 'Mehmet',
        date: '2026-05-10',
        shiftType: 'night',
        startTime: '20:00',
        endTime: '08:00',
      }),
      assignment({
        id: 'day-1',
        personnelId: 'p1',
        personnelName: 'Mehmet',
        date: '2026-05-11',
        shiftType: 'day',
      }),
    ]);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      type: 'rest',
      severity: 'error',
      date: '2026-05-11',
      deviceId: 'dev-1',
      shiftType: 'day',
      alertKey: 'rest|day-1',
    });
  });

  it('flags more than five shifts in a single week', () => {
    const warnings = computeValidationWarnings([
      assignment({ id: 'w1', personnelId: 'p1', personnelName: 'Ali', date: '2026-05-04', shiftType: 'day' }),
      assignment({ id: 'w2', personnelId: 'p1', personnelName: 'Ali', date: '2026-05-05', shiftType: 'day' }),
      assignment({ id: 'w3', personnelId: 'p1', personnelName: 'Ali', date: '2026-05-06', shiftType: 'day' }),
      assignment({ id: 'w4', personnelId: 'p1', personnelName: 'Ali', date: '2026-05-07', shiftType: 'day' }),
      assignment({ id: 'w5', personnelId: 'p1', personnelName: 'Ali', date: '2026-05-08', shiftType: 'day' }),
      assignment({ id: 'w6', personnelId: 'p1', personnelName: 'Ali', date: '2026-05-09', shiftType: 'day' }),
    ]);

    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      type: 'overload',
      severity: 'warning',
      alertKey: 'overload|p1|2026-05-03',
    });
    expect(warnings[0].message).toContain('6 vardiya');
  });
});

describe('computeHolidayAssignmentWarning', () => {
  it('returns the reminder when someone is assigned on an official holiday', () => {
    const message = computeHolidayAssignmentWarning(
      [assignment({ id: 'h1', personnelId: 'p1', date: '2026-01-01', shiftType: 'day' })],
      2026,
      1,
    );

    expect(message).toBe('Resmî tatil vardiyası — ek mesai planlaması doğrulayın');
  });

  it('returns null when no assignment falls on a holiday', () => {
    const message = computeHolidayAssignmentWarning(
      [assignment({ id: 'h1', personnelId: 'p1', date: '2026-01-02', shiftType: 'day' })],
      2026,
      1,
    );

    expect(message).toBeNull();
  });
});
