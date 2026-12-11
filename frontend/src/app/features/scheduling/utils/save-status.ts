/**
 * Faz 5 — workspace save-status indicator.
 *
 * The workspace writes to the API immediately; there is no local draft buffer
 * to lose. The indicator therefore communicates the two states a supervisor
 * cares about: "a write is in flight" and "everything is persisted".
 */
export type WorkspaceSaveState = 'saving' | 'failed' | 'saved';

export interface WorkspaceSaveInput {
  hasSchedule: boolean;
  executing: boolean;
  hasError: boolean;
}

/** Returns null when there is no schedule to describe. */
export function resolveWorkspaceSaveState(
  input: WorkspaceSaveInput,
): WorkspaceSaveState | null {
  if (!input.hasSchedule) return null;
  if (input.executing) return 'saving';
  if (input.hasError) return 'failed';
  return 'saved';
}

export function workspaceSaveLabel(
  state: WorkspaceSaveState | null,
  version: number,
): string {
  switch (state) {
    case 'saving':
      return 'İşleniyor…';
    case 'failed':
      return 'Son işlem başarısız';
    case 'saved':
      return version > 0
        ? `Değişiklikler kaydedildi · v${version}`
        : 'Değişiklikler kaydedildi';
    default:
      return '';
  }
}
