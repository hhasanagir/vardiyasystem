import { describe, expect, it } from 'vitest';
import type { AssignmentDTO, RosterMember } from '../../models';
import { filterAssignments, filterRoster, type GridFilterContext } from '../grid-filters';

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

function person(overrides: Partial<RosterMember> = {}): RosterMember {
  return { id: 'p-1', name: 'Ayşe Yılmaz', role: 'technician', groupId: null, ...overrides };
}

function ctx(overrides: Partial<GridFilterContext> = {}): GridFilterContext {
  return {
    personnelIds: [],
    deviceIds: [],
    shiftTypes: [],
    conflict: null,
    searchTerm: '',
    conflictPersonnelIds: new Set<string>(),
    ...overrides,
  };
}

describe('filterAssignments', () => {
  const list = [
    assignment({ id: 'a-1', personnelId: 'p-1', shiftType: 'day', deviceId: 'd-1', deviceCode: 'MR-1' }),
    assignment({ id: 'a-2', personnelId: 'p-2', personnelName: 'Mehmet Kaya', shiftType: 'night', deviceId: null }),
    assignment({ id: 'a-3', personnelId: 'p-3', personnelName: 'Zeynep Ak', shiftType: 'evening', deviceId: 'd-2', deviceCode: 'CT-2' }),
  ];

  it('filters by personnel', () => {
    expect(filterAssignments(list, ctx({ personnelIds: ['p-2'] })).map(a => a.id)).toEqual(['a-2']);
  });

  it('filters devices and drops device-free assignments', () => {
    expect(filterAssignments(list, ctx({ deviceIds: ['d-2'] })).map(a => a.id)).toEqual(['a-3']);
  });

  it('filters by shift type', () => {
    expect(filterAssignments(list, ctx({ shiftTypes: ['night', 'evening'] })).map(a => a.id)).toEqual(['a-2', 'a-3']);
  });

  it('keeps only conflicting people for the conflict filter', () => {
    const result = filterAssignments(list, ctx({ conflict: 'conflict', conflictPersonnelIds: new Set(['p-2']) }));
    expect(result.map(a => a.id)).toEqual(['a-2']);
  });

  it('keeps only clean people for the clean filter', () => {
    const result = filterAssignments(list, ctx({ conflict: 'clean', conflictPersonnelIds: new Set(['p-2']) }));
    expect(result.map(a => a.id)).toEqual(['a-1', 'a-3']);
  });

  it('searches name, device code and shift type', () => {
    expect(filterAssignments(list, ctx({ searchTerm: 'mr-1' })).map(a => a.id)).toEqual(['a-1']);
    expect(filterAssignments(list, ctx({ searchTerm: 'zeynep' })).map(a => a.id)).toEqual(['a-3']);
    expect(filterAssignments(list, ctx({ searchTerm: 'night' })).map(a => a.id)).toEqual(['a-2']);
  });
});

describe('filterRoster', () => {
  const roster = [
    person({ id: 'p-1', name: 'Ayşe Yılmaz' }),
    person({ id: 'p-2', name: 'Mehmet Kaya', role: 'supervisor' }),
    person({ id: 'p-3', name: 'Zeynep Ak' }),
  ];

  it('keeps everyone when no constraint is active', () => {
    const ctx1 = ctx();
    expect(filterRoster(roster, [], ctx1).map(p => p.id)).toEqual(['p-1', 'p-2', 'p-3']);
  });

  it('hides people without a matching device assignment when a device is selected', () => {
    const visible = [assignment({ personnelId: 'p-1', deviceId: 'd-1' })];
    const ctx1 = ctx({ deviceIds: ['d-1'] });
    expect(filterRoster(roster, filterAssignments(visible, ctx1), ctx1).map(p => p.id)).toEqual(['p-1']);
  });

  it('hides people without a matching shift assignment when a shift is selected', () => {
    const visible = [assignment({ personnelId: 'p-3', shiftType: 'night' })];
    const ctx1 = ctx({ shiftTypes: ['night'] });
    expect(filterRoster(roster, filterAssignments(visible, ctx1), ctx1).map(p => p.id)).toEqual(['p-3']);
  });

  it('keeps unassigned people for a clean conflict filter', () => {
    const ctx1 = ctx({ conflict: 'clean', conflictPersonnelIds: new Set(['p-2']) });
    expect(filterRoster(roster, [], ctx1).map(p => p.id)).toEqual(['p-1', 'p-3']);
  });

  it('drops unassigned people for the conflict filter', () => {
    const ctx1 = ctx({ conflict: 'conflict', conflictPersonnelIds: new Set(['p-2']) });
    expect(filterRoster(roster, [], ctx1).map(p => p.id)).toEqual(['p-2']);
  });

  it('applies personnel and search filters', () => {
    expect(filterRoster(roster, [], ctx({ personnelIds: ['p-1'] })).map(p => p.id)).toEqual(['p-1']);
    expect(filterRoster(roster, [], ctx({ searchTerm: 'supervisor' })).map(p => p.id)).toEqual(['p-2']);
  });
});
