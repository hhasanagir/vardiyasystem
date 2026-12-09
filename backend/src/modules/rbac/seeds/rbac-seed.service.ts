import { Injectable, Logger } from '@nestjs/common';
import { Prisma, RbacRoleName } from '@prisma/client';
import { PrismaService } from '../../../prisma.service';
import {
  RbacRolesSeed,
  RbacPermissionsSeed,
  RbacRolePermissionSeed,
} from './rbac-seed.data';

@Injectable()
export class RbacSeedService {
  private readonly logger = new Logger(RbacSeedService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Idempotently reconciles the committed RBAC seed with the database.
   *
   * The previous implementation returned early as soon as any role existed,
   * so new role-permission grants added to `rbac-seed.data.ts` never reached
   * already-seeded databases. This version is additive: it ensures every
   * seeded role and permission exists and inserts any missing role-permission
   * links. It never deletes roles, permissions or grants, and it never touches
   * organisation-specific roles that are not part of the committed seed.
   */
  async seed() {
    try {
      await this.prisma.role.count();
    } catch {
      this.logger.warn('RBAC tables not available yet, skipping seed');
      return;
    }

    this.logger.log('Reconciling RBAC roles, permissions and grants...');
    let addedRolePermissions = 0;

    const roleIds = await this.prisma.$transaction(
      async (tx: Prisma.TransactionClient) => {
        const resolvedRoles: Record<string, string> = {};

        for (const roleData of RbacRolesSeed) {
          const role = await tx.role.upsert({
            where: { name: roleData.name as RbacRoleName },
            create: {
              name: roleData.name as RbacRoleName,
              label: roleData.label,
              description: roleData.description,
              level: roleData.level,
              isSystem: roleData.isSystem,
            },
            update: {
              label: roleData.label,
              description: roleData.description,
              level: roleData.level,
            },
          });
          resolvedRoles[roleData.name] = role.id;
        }

        for (const roleData of RbacRolesSeed) {
          if (roleData.parentName && resolvedRoles[roleData.parentName]) {
            await tx.role.update({
              where: { id: resolvedRoles[roleData.name] },
              data: { parentId: resolvedRoles[roleData.parentName] },
            });
          }
        }

        const permissionIds: Record<string, string> = {};
        for (const permData of RbacPermissionsSeed) {
          const perm = await tx.permission.upsert({
            where: { name: permData.name },
            create: {
              name: permData.name,
              label: permData.label,
              module: permData.module,
              action: permData.action,
            },
            update: {
              label: permData.label,
              module: permData.module,
              action: permData.action,
            },
          });
          permissionIds[permData.name] = perm.id;
        }

        for (const [roleName, permNames] of Object.entries(
          RbacRolePermissionSeed,
        )) {
          const roleId = resolvedRoles[roleName];
          if (!roleId) continue;

          const rpData = permNames
            .filter((pn) => permissionIds[pn])
            .map((pn) => ({
              roleId,
              permissionId: permissionIds[pn],
            }));

          if (rpData.length > 0) {
            const result = await tx.rolePermission.createMany({
              data: rpData,
              skipDuplicates: true,
            });
            addedRolePermissions += result.count;
          }
        }

        return resolvedRoles;
      },
      { timeout: 60000 },
    );

    this.logger.log(
      `Reconciled ${Object.keys(roleIds).length} roles and ${RbacPermissionsSeed.length} permissions; added ${addedRolePermissions} role-permission grant(s)`,
    );

    await this.computeRolePaths();
  }

  private async computeRolePaths(): Promise<void> {
    try {
      await this.prisma.$queryRawUnsafe(
        `WITH RECURSIVE role_tree AS (
           SELECT id, text2ltree(name::text) AS path
           FROM roles
           WHERE "parentId" IS NULL
           UNION ALL
           SELECT r.id, rt.path || replace(r.name::text, '-', '_')
           FROM roles r
           INNER JOIN role_tree rt ON r."parentId" = rt.id
         )
         UPDATE roles SET path = role_tree.path
         FROM role_tree
         WHERE roles.id = role_tree.id AND roles.path IS NULL`,
      );
      this.logger.log('Computed ltree paths for roles');
    } catch {
      this.logger.warn(
        'Failed to compute role paths (ltree may not be available)',
      );
    }
  }
}
