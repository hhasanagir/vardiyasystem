import { describe, expect, it } from 'vitest';
import { ScheduleStore } from '../schedule.store';
import type { RosterMember } from '../../models';

const roster: RosterMember[] = [
  { id: 'p-1', name: 'Ayşe Yılmaz', role: 'technician', groupId: 'g-1' },
  { id: 'p-2', name: 'Mehmet Kaya', role: 'supervisor', groupId: 'g-2' },
];

describe('ScheduleStore — roster rows', () => {
  it('keeps the full active roster for the grid', () => {
    const store = new ScheduleStore();
    store.setRoster(roster);

    expect(store.roster()).toHaveLength(2);
    expect(store.filteredRoster()).toHaveLength(2);
  });

  it('applies the active search term to roster names and roles', () => {
    const store = new ScheduleStore();
    store.setRoster(roster);
    store.setSearchTerm('mehmet');

    expect(store.filteredRoster().map(p => p.id)).toEqual(['p-2']);

    store.setSearchTerm('technician');
    expect(store.filteredRoster().map(p => p.id)).toEqual(['p-1']);
  });

  it('applies the personnel filter to the roster', () => {
    const store = new ScheduleStore();
    store.setRoster(roster);
    store.setFilters({ personnelIds: ['p-1'], deviceIds: [], shiftTypes: [], status: null, hasConflict: null, qualification: null });

    expect(store.filteredRoster().map(p => p.id)).toEqual(['p-1']);
  });

  it('drops the roster on clearAll so a unit change cannot leak people', () => {
    const store = new ScheduleStore();
    store.setRoster(roster);

    store.clearAll();

    expect(store.roster()).toEqual([]);
  });
});
