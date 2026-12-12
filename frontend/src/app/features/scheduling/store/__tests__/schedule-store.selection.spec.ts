import { describe, expect, it } from 'vitest';
import { ScheduleStore } from '../schedule.store';
import type { AssignmentDTO, Schedule } from '../../models';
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

describe('ScheduleStore — bulk selection', () => {
  it('toggles assignments in and out of the selection', () => {
    const store = new ScheduleStore();
    store.loadSchedule(scheduleWith([assignment({ id: 'a-1' }), assignment({ id: 'a-2' })]));

    store.toggleAssignmentSelection('a-1');
    store.toggleAssignmentSelection('a-2');
    expect(store.selectedAssignmentIds()).toEqual(['a-1', 'a-2']);
    expect(store.selectedAssignmentCount()).toBe(2);

    store.toggleAssignmentSelection('a-1');
    expect(store.selectedAssignmentIds()).toEqual(['a-2']);
  });

  it('deduplicates a bulk selection and clears the single selection', () => {
    const store = new ScheduleStore();
    store.selectAssignment('a-1');
    store.setAssignmentSelection(['a-2', 'a-2', 'a-3']);

    expect(store.selectedAssignmentIds()).toEqual(['a-2', 'a-3']);
    expect(store.selectedAssignmentId()).toBeNull();
  });

  it('clears the bulk selection and keeps it out of the single-selection path', () => {
    const store = new ScheduleStore();
    store.setAssignmentSelection(['a-1']);
    store.clearAssignmentSelection();
    expect(store.selectedAssignmentCount()).toBe(0);

    store.setAssignmentSelection(['a-1']);
    store.selectAssignment('a-2');
    expect(store.selectedAssignmentIds()).toEqual([]);
    expect(store.selectedAssignmentId()).toBe('a-2');
  });

  it('prunes ids that disappear when the schedule reloads', () => {
    const store = new ScheduleStore();
    store.loadSchedule(scheduleWith([assignment({ id: 'a-1' }), assignment({ id: 'a-2' })]));
    store.setAssignmentSelection(['a-1', 'a-2']);

    store.loadSchedule(scheduleWith([assignment({ id: 'a-2' })]));
    expect(store.selectedAssignmentIds()).toEqual(['a-2']);
  });

  it('selects only filtered assignments through the same source of truth', () => {
    const store = new ScheduleStore();
    store.loadSchedule(scheduleWith([
      assignment({ id: 'a-1', shiftType: 'day' }),
      assignment({ id: 'a-2', shiftType: 'night' }),
    ]));
    store.setFilters(filters({ shiftTypes: ['night'] }));

    store.setAssignmentSelection(store.filteredAssignments().map(a => a.id));
    expect(store.selectedAssignmentIds()).toEqual(['a-2']);
  });

  it('clears the bulk selection on clearAll and clearSelection', () => {
    const store = new ScheduleStore();
    store.setAssignmentSelection(['a-1']);
    store.clearSelection();
    expect(store.selectedAssignmentCount()).toBe(0);

    store.setAssignmentSelection(['a-1']);
    store.clearAll();
    expect(store.selectedAssignmentCount()).toBe(0);
  });
});
