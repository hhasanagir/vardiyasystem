import { describe, expect, it } from 'vitest';
import { ScheduleStore } from '../schedule.store';
import type { Schedule, ScheduleCapacityReport } from '../../models';

/**
 * Faz 5 — the workspace must never let a supervisor act on a stale plan without
 * saying so. `dirty` is set by the realtime `schedule:updated` event and must be
 * cleared as soon as the client reloads the authoritative schedule.
 */
function fakeSchedule(): Schedule {
  return {
    id: 'schedule-1',
    status: 'draft',
    version: 1,
  } as unknown as Schedule;
}

describe('ScheduleStore — stale (remote change) lifecycle', () => {
  it('starts clean', () => {
    const store = new ScheduleStore();
    expect(store.dirty()).toBe(false);
  });

  it('flags the plan as stale when a remote update arrives', () => {
    const store = new ScheduleStore();
    store.setDirty(true);
    expect(store.dirty()).toBe(true);
  });

  it('clears the stale flag after the schedule is reloaded', () => {
    const store = new ScheduleStore();
    store.setDirty(true);
    store.loadSchedule(fakeSchedule());
    expect(store.dirty()).toBe(false);
    expect(store.scheduleId()).toBe('schedule-1');
  });

  it('clears stale and capacity state on clearAll (regression guard)', () => {
    const store = new ScheduleStore();
    store.setDirty(true);
    store.setCapacity({} as ScheduleCapacityReport);
    store.setCapacityError('boom');

    store.clearAll();

    expect(store.dirty()).toBe(false);
    expect(store.capacity()).toBeNull();
    expect(store.capacityLoading()).toBe(false);
    expect(store.capacityError()).toBeNull();
  });
});
