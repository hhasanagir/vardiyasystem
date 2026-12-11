import { describe, it, expect } from 'vitest';
import {
  resolveWorkspaceSaveState,
  workspaceSaveLabel,
} from '../save-status';

describe('Faz 5 — workspace save status', () => {
  it('is hidden without a schedule', () => {
    expect(
      resolveWorkspaceSaveState({ hasSchedule: false, executing: true, hasError: true }),
    ).toBeNull();
    expect(workspaceSaveLabel(null, 0)).toBe('');
  });

  it('prioritizes the in-flight write over a previous error', () => {
    expect(
      resolveWorkspaceSaveState({ hasSchedule: true, executing: true, hasError: true }),
    ).toBe('saving');
  });

  it('reports the last failed write when idle', () => {
    expect(
      resolveWorkspaceSaveState({ hasSchedule: true, executing: false, hasError: true }),
    ).toBe('failed');
  });

  it('reports the schedule as saved when idle and healthy', () => {
    expect(
      resolveWorkspaceSaveState({ hasSchedule: true, executing: false, hasError: false }),
    ).toBe('saved');
  });

  it('includes the persisted version in the saved label', () => {
    expect(workspaceSaveLabel('saved', 12)).toBe('Değişiklikler kaydedildi · v12');
    expect(workspaceSaveLabel('saved', 0)).toBe('Değişiklikler kaydedildi');
    expect(workspaceSaveLabel('saving', 12)).toBe('İşleniyor…');
    expect(workspaceSaveLabel('failed', 12)).toBe('Son işlem başarısız');
  });
});
