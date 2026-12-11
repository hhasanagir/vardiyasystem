import { describe, expect, it } from 'vitest';
import {
  DEFAULT_QUICK_ASSIGN_SHIFT,
  QUICK_ASSIGN_SHIFTS,
  buildQuickAssignPayload,
  resolveQuickAssignShift,
  toQuickAssignError,
  type QuickAssignCell,
} from '../quick-assign';

const cell: QuickAssignCell = {
  date: '2026-12-14',
  personnelId: 'p-1',
  personnelName: 'Ayşe Yılmaz',
  personnelType: 'technician',
  groupId: 'g-1',
};

const schedule = { unitId: 'unit-1' };

describe('quick assignment payload', () => {
  it('defaults to the canonical day shift', () => {
    expect(DEFAULT_QUICK_ASSIGN_SHIFT).toBe('day');
    expect(resolveQuickAssignShift(DEFAULT_QUICK_ASSIGN_SHIFT)).toMatchObject({
      startTime: '08:00',
      endTime: '16:00',
    });
  });

  it('builds a device-free person assignment for the schedule unit', () => {
    const payload = buildQuickAssignPayload({ schedule, cell, shiftType: 'day' });

    expect(payload).toMatchObject({
      personnelId: 'p-1',
      personnelName: 'Ayşe Yılmaz',
      unitId: 'unit-1',
      personnelGroupId: 'g-1',
      deviceId: null,
      kind: 'person',
      source: 'manual',
      date: '2026-12-14',
      shiftType: 'day',
      startTime: '08:00',
      endTime: '16:00',
      personnelType: 'technician',
    });
  });

  it.each(QUICK_ASSIGN_SHIFTS.map(s => [s.value, s.startTime, s.endTime]))(
    'uses the seeded window for the %s shift (%s-%s)',
    (shiftType, startTime, endTime) => {
      const payload = buildQuickAssignPayload({ schedule, cell, shiftType });
      expect(payload.shiftType).toBe(shiftType);
      expect(payload.startTime).toBe(startTime);
      expect(payload.endTime).toBe(endTime);
    },
  );

  it('falls back to the day window for an unknown shift value', () => {
    const payload = buildQuickAssignPayload({ schedule, cell, shiftType: 'unknown' });
    expect(payload.shiftType).toBe('day');
    expect(payload.startTime).toBe('08:00');
    expect(payload.endTime).toBe('16:00');
  });

  it('falls back to technician when the roster has no role', () => {
    const payload = buildQuickAssignPayload({
      schedule,
      cell: { ...cell, personnelType: '' },
      shiftType: 'night',
    });
    expect(payload.personnelType).toBe('technician');
    expect(payload.startTime).toBe('00:00');
    expect(payload.endTime).toBe('08:00');
  });
});

describe('quick assignment error feedback', () => {
  it('surfaces the first blocking violation of a 409', () => {
    const message = toQuickAssignError({
      statusCode: 409,
      message: 'Assignment validation failed',
      hasBlocking: true,
      violations: [
        { rule: 'OFF_DAY_CONFLICT', message: 'Ayşe 2026-12-14 tarihinde izinli', severity: 'BLOCKING' },
        { rule: 'REST_RULE_VIOLATION', message: 'Dinlenme süresi yetersiz', severity: 'BLOCKING' },
      ],
    });

    expect(message).toBe('Ayşe 2026-12-14 tarihinde izinli');
  });

  it('keeps a version-conflict 409 as a refresh message', () => {
    const message = toQuickAssignError({
      statusCode: 409,
      serverVersion: 7,
      localVersion: 6,
    });

    expect(message).toContain('başka bir kullanıcı');
  });

  it('maps an unavailable API to the retryable server message', () => {
    expect(toQuickAssignError({ statusCode: 503 })).toContain('Sunucu hatası');
  });
});
