import { describe, expect, it } from 'vitest';
import {
  loadViewState,
  parseViewState,
  saveViewState,
  serializeViewState,
  viewStateKey,
  type KeyValueStore,
  type ScheduleViewState,
} from '../view-state';
import { EMPTY_SCHEDULE_FILTERS } from '../../models/filter.models';

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
  };
}

const state: ScheduleViewState = {
  view: 'personnel',
  filters: { ...EMPTY_SCHEDULE_FILTERS, personnelIds: ['p-1'], shiftTypes: ['night'], hasConflict: true },
  searchTerm: 'ayşe',
};

describe('schedule view state', () => {
  it('builds a unit/month scoped storage key', () => {
    expect(viewStateKey('unit-1', 2026, 12)).toBe('vardiya.schedule.view.unit-1.2026-12');
    expect(viewStateKey('unit-1', 2027, 1)).toBe('vardiya.schedule.view.unit-1.2027-01');
  });

  it('round-trips through serialize/parse', () => {
    const parsed = parseViewState(serializeViewState(state));
    expect(parsed).toEqual(state);
  });

  it('returns null for missing or malformed JSON', () => {
    expect(parseViewState(null)).toBeNull();
    expect(parseViewState('')).toBeNull();
    expect(parseViewState('{not json')).toBeNull();
    expect(parseViewState('"string"')).toBeNull();
  });

  it('falls back to the grid view for an unknown view', () => {
    const parsed = parseViewState(JSON.stringify({ view: 'unknown', filters: {}, searchTerm: 'x' }));
    expect(parsed?.view).toBe('grid');
    expect(parsed?.searchTerm).toBe('x');
  });

  it('sanitizes filter arrays and conflict flags', () => {
    const parsed = parseViewState(JSON.stringify({
      view: 'grid',
      filters: {
        personnelIds: ['p-1', 42, null],
        deviceIds: 'not-an-array',
        shiftTypes: ['day'],
        hasConflict: 'yes',
      },
      searchTerm: 7,
    }));
    expect(parsed?.filters.personnelIds).toEqual(['p-1']);
    expect(parsed?.filters.deviceIds).toEqual([]);
    expect(parsed?.filters.shiftTypes).toEqual(['day']);
    expect(parsed?.filters.hasConflict).toBeNull();
    expect(parsed?.searchTerm).toBe('');
  });

  it('persists and reloads through a storage implementation', () => {
    const storage = memoryStore();
    const key = viewStateKey('unit-1', 2026, 12);
    saveViewState(storage, key, state);
    expect(loadViewState(storage, key)).toEqual(state);
  });

  it('never throws when storage is unavailable', () => {
    const throwing: KeyValueStore = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('quota'); },
    };
    expect(loadViewState(throwing, 'key')).toBeNull();
    expect(() => saveViewState(throwing, 'key', state)).not.toThrow();
    expect(loadViewState(null, 'key')).toBeNull();
    expect(() => saveViewState(undefined, 'key', state)).not.toThrow();
  });
});
