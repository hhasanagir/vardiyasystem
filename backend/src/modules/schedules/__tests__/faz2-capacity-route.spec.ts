import 'reflect-metadata';
import { describe, it, expect } from 'vitest';
import { SchedulesDDDController } from '../schedules-ddd.controller';
import { UNIT_SCOPE_KEY } from '../../rbac/decorators/unit-scope.decorator';
import { PERMISSIONS_KEY } from '../../rbac/decorators/permissions.decorator';
import { AUDIT_METADATA_KEY } from '../../audit-log/audit.constants';
import { MinRole } from '../../../guards/min-role';

const ROLES_KEY = 'roles';

/**
 * Faz 2 — contract for the read-only capacity endpoint.
 *
 * It must be tenant/unit-scoped exactly like every other schedule read, require
 * only schedule.read (VIEWER+), and never write an audit row (it is a read).
 *
 * The handler is read from its property descriptor rather than as
 * `prototype.getCapacity` so the metadata lookup does not detach the method
 * (which would trip `@typescript-eslint/unbound-method`).
 */
function routeHandler(): object {
  const descriptor = Object.getOwnPropertyDescriptor(
    SchedulesDDDController.prototype,
    'getCapacity',
  );
  if (!descriptor || typeof descriptor.value !== 'function') {
    throw new Error('getCapacity handler not found');
  }
  return descriptor.value as object;
}

describe('Faz 2 — GET /schedules-ddd/:id/capacity route contract', () => {
  it('declares the schedule-id unit scope', () => {
    expect(Reflect.getMetadata(UNIT_SCOPE_KEY, routeHandler())).toEqual({
      entityType: 'schedule',
      idParam: 'id',
    });
  });

  it('requires schedule.read and VIEWER+', () => {
    const permissions =
      (Reflect.getMetadata(PERMISSIONS_KEY, routeHandler()) as
        string[] | undefined) ?? [];
    expect(permissions).toContain('schedule.read');

    const roles =
      (Reflect.getMetadata(ROLES_KEY, routeHandler()) as
        string[] | undefined) ?? [];
    expect(roles).toContain(MinRole.VIEWER);
  });

  it('is read-only (not audited as a mutation)', () => {
    expect(
      Reflect.getMetadata(AUDIT_METADATA_KEY, routeHandler()),
    ).toBeUndefined();
  });
});
