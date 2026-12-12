import { describe, expect, it } from 'vitest';
import type { AssignmentDTO } from '../../models';
import {
  buildBulkPreview,
  buildBulkShiftChanges,
  changedFields,
  resolveBulkTargets,
} from '../bulk-edit';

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

describe('buildBulkShiftChanges', () => {
  it('uses the canonical shift window', () => {
    expect(buildBulkShiftChanges('night')).toEqual({
      shiftType: 'night',
      startTime: '00:00',
      endTime: '08:00',
    });
  });

  it('falls back to the day shift for unknown values', () => {
    expect(buildBulkShiftChanges('unknown').shiftType).toBe('day');
  });
});

describe('resolveBulkTargets', () => {
  it('resolves ids against the schedule and preserves selection order', () => {
    const list = [assignment({ id: 'a-1' }), assignment({ id: 'a-2' }), assignment({ id: 'a-3' })];
    expect(resolveBulkTargets(list, ['a-3', 'a-1']).map(a => a.id)).toEqual(['a-3', 'a-1']);
  });

  it('ignores ids that no longer exist', () => {
    expect(resolveBulkTargets([assignment({ id: 'a-1' })], ['a-1', 'gone']).map(a => a.id)).toEqual(['a-1']);
  });

  it('returns empty for an empty selection', () => {
    expect(resolveBulkTargets([assignment()], [])).toEqual([]);
  });
});

describe('changedFields', () => {
  it('reports only fields that differ', () => {
    const target = assignment({ shiftType: 'day', startTime: '08:00', endTime: '16:00' });
    expect(changedFields(target, { shiftType: 'day', startTime: '08:00', endTime: '16:00' })).toEqual([]);
    expect(changedFields(target, { shiftType: 'night', startTime: '00:00', endTime: '08:00' }))
      .toEqual(['shiftType', 'startTime', 'endTime']);
  });
});

describe('buildBulkPreview', () => {
  it('splits targets into changed and unchanged', () => {
    const list = [
      assignment({ id: 'a-1', shiftType: 'day', startTime: '08:00', endTime: '16:00' }),
      assignment({ id: 'a-2', shiftType: 'night', startTime: '00:00', endTime: '08:00' }),
    ];

    const preview = buildBulkPreview(list, ['a-1', 'a-2'], buildBulkShiftChanges('night'));
    expect(preview.changed.map(a => a.id)).toEqual(['a-1']);
    expect(preview.unchanged.map(a => a.id)).toEqual(['a-2']);
  });

  it('reports nothing changed when the selection already matches', () => {
    const list = [assignment({ id: 'a-1', shiftType: 'evening', startTime: '16:00', endTime: '00:00' })];
    const preview = buildBulkPreview(list, ['a-1'], buildBulkShiftChanges('evening'));
    expect(preview.changed).toHaveLength(0);
    expect(preview.unchanged).toHaveLength(1);
  });
});
