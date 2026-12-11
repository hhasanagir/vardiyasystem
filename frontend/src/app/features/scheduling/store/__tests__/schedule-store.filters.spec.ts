import { describe, expect, it } from 'vitest';
import { ScheduleStore } from '../schedule.store';
import type {
  AssignmentDTO,
  ConflictDTO,
  RosterMember,
  Schedule,
  ValidationResult,
} from '../../models';
import { EMPTY_SCHEDULE_FILTERS, type ScheduleFilters } from '../../models/filter.models';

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

function scheduleWith(assignments: AssignmentDTO[]): Schedule {
  return {
    id: 's-1',
    unitId: 'u-1',
    month: 12,
    year: 2026,
    status: 'draft',
    version: 1,
    createdById: null,
    publishedAt: null,
    assignments,
    approvalData: null,
  };
}

function filters(overrides: Partial<ScheduleFilters> = {}): ScheduleFilters {
  return { ...EMPTY_SCHEDULE_FILTERS, ...overrides };
}

function conflictFor(personnelId: string): ConflictDTO {
  return {
    id: `c-${personnelId}`,
    code: 'PERSON_OVERLAP',
    severity: 'ERROR',
    message: 'Çakışma',
    context: { personnelId, date: '2026-12-01', shiftType: 'day', startTime: '08:00', endTime: '16:00' },
    isHardConstraint: true,
    isOverridable: false,
    detectedAt: '2026-12-01T00:00:00.000Z',
  };
}

const roster: RosterMember[] = [
  { id: 'p-1', name: 'Ayşe Yılmaz', role: 'technician', groupId: null },
  { id: 'p-2', name: 'Mehmet Kaya', role: 'supervisor', groupId: null },
];

describe('ScheduleStore — grid filters', () => {
  it('filters assignments by shift and personnel', () => {
    const store = new ScheduleStore();
    store.loadSchedule(scheduleWith([
      assignment({ id: 'a-1', personnelId: 'p-1', shiftType: 'day' }),
      assignment({ id: 'a-2', personnelId: 'p-2', personnelName: 'Mehmet Kaya', shiftType: 'night' }),
    ]));

    store.setFilters(filters({ shiftTypes: ['night'] }));
    expect(store.filteredAssignments().map(a => a.id)).toEqual(['a-2']);

    store.setFilters(filters({ personnelIds: ['p-1'] }));
    expect(store.filteredAssignments().map(a => a.id)).toEqual(['a-1']);
  });

  it('hides unassigned roster rows under a shift filter but keeps them when clean', () => {
    const store = new ScheduleStore();
    store.setRoster(roster);
    store.loadSchedule(scheduleWith([assignment({ personnelId: 'p-1', shiftType: 'day' })]));

    store.setFilters(filters({ shiftTypes: ['night'] }));
    expect(store.filteredRoster().map(p => p.id)).toEqual([]);

    store.setFilters(filters({ hasConflict: false }));
    expect(store.filteredRoster().map(p => p.id)).toEqual(['p-1', 'p-2']);
  });

  it('uses the validation conflicts for the conflict filter', () => {
    const store = new ScheduleStore();
    store.loadSchedule(scheduleWith([
      assignment({ id: 'a-1', personnelId: 'p-1' }),
      assignment({ id: 'a-2', personnelId: 'p-2', personnelName: 'Mehmet Kaya' }),
    ]));
    store.setValidation({
      hardViolations: { total: 1, conflicts: [conflictFor('p-2')] },
      softViolations: { total: 0, warnings: [] },
    } as unknown as ValidationResult);

    store.setFilters(filters({ hasConflict: true }));
    expect(store.filteredAssignments().map(a => a.id)).toEqual(['a-2']);

    store.setFilters(filters({ hasConflict: false }));
    expect(store.filteredAssignments().map(a => a.id)).toEqual(['a-1']);
  });

  it('reports active filters including the search term', () => {
    const store = new ScheduleStore();
    expect(store.hasActiveFilters()).toBe(false);

    store.setFilters(filters({ deviceIds: ['d-1'] }));
    expect(store.hasActiveFilters()).toBe(true);

    store.clearFilters();
    expect(store.hasActiveFilters()).toBe(false);

    store.setSearchTerm('ayşe');
    expect(store.hasActiveFilters()).toBe(true);
  });

  it('resets filters on clearAll', () => {
    const store = new ScheduleStore();
    store.setFilters(filters({ personnelIds: ['p-1'] }));
    store.clearAll();
    expect(store.filters()).toEqual(EMPTY_SCHEDULE_FILTERS);
  });

  it('offers roster people as personnel filter options', () => {
    const store = new ScheduleStore();
    store.setRoster(roster);
    store.loadSchedule(scheduleWith([assignment({ personnelId: 'p-9', personnelName: 'Ali Veli' })]));

    expect(store.uniquePersonnel().map(p => p.id).sort()).toEqual(['p-1', 'p-2', 'p-9']);
  });
});
