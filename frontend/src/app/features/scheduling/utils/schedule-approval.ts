/**
 * Canonical schedule approver roles.
 *
 * Mirrors the backend `SCHEDULE_APPROVER_ROLES` set in
 * `backend/src/models/schedule-status.ts`. Permission checks alone are not
 * enough: the API also enforces a minimum role, so an actor can hold
 * `schedule.approve` yet still be denied. These helpers keep the toolbar from
 * showing an action that would always fail.
 */
export const SCHEDULE_APPROVER_ROLE_NAMES = [
  'IMAGING_DIRECTOR',
  'HOSPITAL_ADMIN',
  'SYSTEM_ADMIN',
] as const;

/** Whether the actor's RBAC role names include a canonical approver role. */
export function hasScheduleApproverRole(roleNames: readonly string[]): boolean {
  const allowed = SCHEDULE_APPROVER_ROLE_NAMES as readonly string[];
  return roleNames.some((role) => allowed.includes(role));
}

/**
 * Whether an approval/rejection action should be offered: the permission must
 * be granted AND the actor must hold a role the backend accepts.
 */
export function canUseApprovalAction(
  permissionGranted: boolean,
  roleNames: readonly string[],
): boolean {
  return permissionGranted && hasScheduleApproverRole(roleNames);
}
