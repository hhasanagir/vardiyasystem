import { describe, expect, it } from 'vitest';
import type { AssignmentDTO } from '../../models';
import {
  buildMovePayload,
  findAssignmentAt,
  isSameGridCell,
  moveSummary,
  type AssignmentMoveTarget,
} from '../move-assignment';

function assignment(overrides: Partial<AssignmentDTO> = {}): AssignmentDTO {
  return {
    id: 'a-1',
    scheduleId: 's-1',
    personnelId: 'p-1',
    personnelName: 'Ayşe Yılmaz',
    deviceId: 'd-1',
    deviceCode: 'MR-1',
    unitId: 'unit-1',
    personnelGroupId: 'g-1',
    shiftTemplateId: 't-1',
    kind: 'device',
    source: 'manual',
    date: '2026-12-01',
    shiftType: 'night',
    startTime: '00:00',
    endTime: '08:00',
    personnelType: 'technician',
    isConfirmed: true,
    overrideReason: 'Eski gerekçe',
    overriddenBy: 'u-1',
    overriddenAt: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

const target: AssignmentMoveTarget = {
  personnelId: 'p-2',
  personnelName: 'Mehmet Kaya',
  personnelType: 'supervisor',
  groupId: 'g-2',
  date: '2026-12-05',
};

describe('grid move payload', () => {
  it('changes identity and date while preserving the shift window and device', () => {
    const payload = buildMovePayload(assignment(), target);

    expect(payload).toMatchObject({
      personnelId: 'p-2',
      personnelName: 'Mehmet Kaya',
      personnelGroupId: 'g-2',
      personnelType: 'supervisor',
      date: '2026-12-05',
      deviceId: 'd-1',
      shiftTemplateId: 't-1',
      kind: 'device',
      shiftType: 'night',
      startTime: '00:00',
      endTime: '08:00',
      unitId: 'unit-1',
      source: 'manual',
      isConfirmed: false,
    });
    expect(payload).not.toHaveProperty('deviceCode');
    expect(payload.overrideReason).toBeNull();
    expect(payload.overriddenBy).toBeNull();
    expect(payload.overriddenAt).toBeNull();
  });

  it('falls back to the source personnel type when the target has none', () => {
    const payload = buildMovePayload(assignment({ kind: 'person' }), { ...target, personnelType: '' });
    expect(payload.kind).toBe('person');
    expect(payload.personnelType).toBe('technician');
  });

  it('detects dropping onto the source cell', () => {
    expect(isSameGridCell(assignment(), {
      ...target,
      personnelId: 'p-1',
      date: '2026-12-01',
    })).toBe(true);
    expect(isSameGridCell(assignment(), target)).toBe(false);
  });

  it('finds any occupant of the target person/day regardless of shift', () => {
    const list = [
      assignment({ id: 'a-1', personnelId: 'p-1', date: '2026-12-01' }),
      assignment({ id: 'a-2', personnelId: 'p-2', date: '2026-12-05', shiftType: 'day' }),
    ];
    expect(findAssignmentAt(list, target)?.id).toBe('a-2');
    expect(findAssignmentAt(list, { personnelId: 'p-3', date: '2026-12-05' })).toBeUndefined();
  });

  it('summarises the move for notifications', () => {
    expect(moveSummary(assignment(), target)).toBe('Ayşe Yılmaz 2026-12-01 → Mehmet Kaya 2026-12-05');
  });
});
