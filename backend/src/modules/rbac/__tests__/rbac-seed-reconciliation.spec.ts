/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-return, @typescript-eslint/no-unsafe-argument, @typescript-eslint/require-await */
// Prisma doubles are intentionally untyped: they emulate query payloads.
import 'reflect-metadata';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RbacSeedService } from '../seeds/rbac-seed.service';
import {
  RbacRolesSeed,
  RbacPermissionsSeed,
  RbacRolePermissionSeed,
} from '../seeds/rbac-seed.data';

/**
 * RBAC seed reconciliation.
 *
 * The seed used to bail out as soon as a single role existed, so permission
 * grants added to `rbac-seed.data.ts` never reached already-seeded databases.
 * These tests pin the additive reconciliation contract: existing roles get the
 * missing links, nothing is deleted and organisation-specific roles are never
 * touched.
 */
describe('RbacSeedService reconciliation', () => {
  let prisma: any;
  let tx: any;
  let service: RbacSeedService;

  const seedRoleNames = new Set(RbacRolesSeed.map((r) => r.name));

  beforeEach(() => {
    vi.clearAllMocks();

    tx = {
      role: {
        upsert: vi.fn(async ({ where, create }: any) => ({
          id: `role-${where.name}`,
          ...create,
          parentId: null,
        })),
        update: vi.fn().mockResolvedValue({}),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
        delete: vi.fn(),
      },
      permission: {
        upsert: vi.fn(async ({ where, create }: any) => ({
          id: `perm-${where.name}`,
          ...create,
        })),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
        delete: vi.fn(),
      },
      rolePermission: {
        createMany: vi.fn().mockResolvedValue({ count: 1 }),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
    };

    prisma = {
      // A populated database: the old implementation would have returned here.
      role: { count: vi.fn().mockResolvedValue(RbacRolesSeed.length) },
      $transaction: vi.fn(async (cb: any) => cb(tx)),
      $queryRawUnsafe: vi.fn().mockResolvedValue([]),
    };

    service = new RbacSeedService(prisma);
  });

  it('reconciles even when roles already exist instead of returning early', async () => {
    await service.seed();

    expect(prisma.role.count).toHaveBeenCalledTimes(1);
    expect(tx.role.upsert).toHaveBeenCalledTimes(RbacRolesSeed.length);
    expect(tx.permission.upsert).toHaveBeenCalledTimes(
      RbacPermissionsSeed.length,
    );
    expect(tx.rolePermission.createMany).toHaveBeenCalled();
  });

  it('only ever upserts the canonical seeded roles, never org-specific roles', async () => {
    await service.seed();

    const upsertedNames = tx.role.upsert.mock.calls.map(
      ([arg]: any[]) => arg.where.name,
    );
    expect(upsertedNames.sort()).toEqual([...seedRoleNames].sort());
    expect(upsertedNames).not.toContain('CUSTOM_ORG_ROLE');
  });

  it('adds missing grants for a pre-existing role with skipDuplicates', async () => {
    await service.seed();

    const imagingDirectorCall = tx.rolePermission.createMany.mock.calls.find(
      ([arg]: any[]) => arg.data[0]?.roleId === 'role-IMAGING_DIRECTOR',
    );

    expect(imagingDirectorCall).toBeDefined();
    const [arg] = imagingDirectorCall!;
    expect(arg.skipDuplicates).toBe(true);
    expect(arg.data.map((row: any) => row.permissionId).sort()).toEqual(
      RbacRolePermissionSeed.IMAGING_DIRECTOR.map((p) => `perm-${p}`).sort(),
    );
    // The six schedule grants that were missing from the runtime matrix.
    expect(arg.data.map((row: any) => row.permissionId)).toEqual(
      expect.arrayContaining([
        'perm-schedule.generate',
        'perm-schedule.reject',
        'perm-schedule.rollback',
        'perm-schedule.submit',
        'perm-schedule.validate',
      ]),
    );
  });

  it('never deletes roles, permissions or grants', async () => {
    await service.seed();

    expect(tx.role.deleteMany).not.toHaveBeenCalled();
    expect(tx.role.delete).not.toHaveBeenCalled();
    expect(tx.permission.deleteMany).not.toHaveBeenCalled();
    expect(tx.permission.delete).not.toHaveBeenCalled();
    expect(tx.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it('still computes ltree role paths after reconciling', async () => {
    await service.seed();

    expect(prisma.$queryRawUnsafe).toHaveBeenCalledTimes(1);
    expect(String(prisma.$queryRawUnsafe.mock.calls[0][0])).toContain(
      'UPDATE roles SET path',
    );
  });

  it('skips quietly when the RBAC tables are not available yet', async () => {
    prisma.role.count.mockRejectedValue(
      new Error('relation "roles" does not exist'),
    );

    await expect(service.seed()).resolves.toBeUndefined();

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.$queryRawUnsafe).not.toHaveBeenCalled();
  });
});
