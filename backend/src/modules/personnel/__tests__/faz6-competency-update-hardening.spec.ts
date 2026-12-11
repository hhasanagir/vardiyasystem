import 'reflect-metadata';
import { describe, it, expect, beforeEach, vi, type Mock } from 'vitest';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PersonnelService } from '../personnel.service';
import { AuditAction } from '../../audit-log/audit-log.service';

/**
 * Faz 6 — hardening for the manual competency write path (`PUT /personnel/:id`).
 *
 * Faz 4 sends only `skills`, `deviceSkills` and the optimistic-lock `version`.
 * These tests pin the guarantees that make that path safe:
 *  - a stale version is rejected without any write,
 *  - only the fields the caller actually sent are persisted,
 *  - client-supplied organizationId can never move a person across tenants,
 *  - an explicit empty array releases a competency (never a silent no-op),
 *  - audit + realtime broadcast still happen on success.
 */
interface PersonnelRow {
  id: string;
  name: string;
  organizationId: string;
  unitId: string;
  version: number;
  skills: string[];
  deviceSkills: string[];
  unit: { id: string; organizationId: string };
}

interface UpdateArgs {
  where: { id: string };
  data: Record<string, unknown>;
  include?: unknown;
}

interface UnitRow {
  id: string;
  organizationId: string;
}

interface PrismaStub {
  personnel: {
    findUnique: Mock<(args: unknown) => Promise<PersonnelRow | null>>;
    update: Mock<(args: UpdateArgs) => Promise<PersonnelRow>>;
  };
  unit: {
    findFirst: Mock<(args: unknown) => Promise<UnitRow>>;
    findUnique: Mock<(args: unknown) => Promise<UnitRow>>;
  };
}

async function expectRejection<E>(promise: Promise<unknown>): Promise<E> {
  try {
    await promise;
  } catch (error) {
    return error as E;
  }
  throw new Error('Expected the call to reject');
}

describe('Faz 6 — personnel competency update hardening', () => {
  const ORG = 'org-1';
  const OTHER_ORG = 'org-2';
  const UNIT_A = 'unit-a';
  const PERSONNEL_ID = 'p-1';

  let prisma: PrismaStub;
  let audit: { log: Mock<(entry: unknown) => Promise<unknown>> };
  let gateway: {
    broadcastPersonnelUpdate: Mock<(payload: unknown) => Promise<unknown>>;
  };
  let eventBus: { publish: Mock<(event: unknown) => void> };
  let service: PersonnelService;

  const before = (): PersonnelRow => ({
    id: PERSONNEL_ID,
    name: 'Ali Veli',
    organizationId: ORG,
    unitId: UNIT_A,
    version: 7,
    skills: ['CT'],
    deviceSkills: ['MR_CERTIFIED'],
    unit: { id: UNIT_A, organizationId: ORG },
  });

  const lastUpdateData = (): Record<string, unknown> =>
    prisma.personnel.update.mock.calls[0][0].data;

  beforeEach(() => {
    vi.clearAllMocks();
    prisma = {
      personnel: {
        findUnique: vi.fn(() => Promise.resolve(before())),
        update: vi.fn((args: UpdateArgs) =>
          Promise.resolve({ ...before(), ...args.data, version: 8 }),
        ),
      },
      unit: {
        findFirst: vi.fn(() =>
          Promise.resolve({ id: UNIT_A, organizationId: ORG }),
        ),
        findUnique: vi.fn(() =>
          Promise.resolve({ id: UNIT_A, organizationId: ORG }),
        ),
      },
    };
    audit = { log: vi.fn(() => Promise.resolve({})) };
    gateway = { broadcastPersonnelUpdate: vi.fn(() => Promise.resolve({})) };
    eventBus = { publish: vi.fn() };
    service = new PersonnelService(
      prisma as unknown as ConstructorParameters<typeof PersonnelService>[0],
      audit as unknown as ConstructorParameters<typeof PersonnelService>[1],
      gateway as unknown as ConstructorParameters<typeof PersonnelService>[2],
      eventBus as unknown as ConstructorParameters<typeof PersonnelService>[3],
    );
  });

  const actor = { userId: 'u-1', organizationId: ORG };

  it('rejects a stale optimistic-lock version before any write', async () => {
    const err = await expectRejection<ConflictException>(
      service.update(
        PERSONNEL_ID,
        {
          skills: ['CT', 'MR_CERTIFIED'],
          deviceSkills: ['MR_CERTIFIED'],
          version: 6,
        },
        actor.userId,
        actor.organizationId,
      ),
    );

    expect(err).toBeInstanceOf(ConflictException);
    expect(err.getStatus()).toBe(409);
    expect(err.getResponse()).toMatchObject({
      currentVersion: 7,
      clientVersion: 6,
      serverVersion: 7,
      localVersion: 6,
    });
    expect(prisma.personnel.update).not.toHaveBeenCalled();
    expect(audit.log).not.toHaveBeenCalled();
    expect(gateway.broadcastPersonnelUpdate).not.toHaveBeenCalled();
  });

  it('persists exactly the provided competency fields and bumps the version', async () => {
    const result = await service.update(
      PERSONNEL_ID,
      {
        skills: ['CT', 'MR_CERTIFIED'],
        deviceSkills: ['MR_CERTIFIED'],
        version: 7,
      },
      actor.userId,
      actor.organizationId,
    );

    expect(result.version).toBe(8);
    expect(prisma.personnel.update).toHaveBeenCalledTimes(1);
    expect(prisma.personnel.update.mock.calls[0][0].where).toEqual({
      id: PERSONNEL_ID,
    });
    expect(lastUpdateData()).toMatchObject({
      skills: ['CT', 'MR_CERTIFIED'],
      deviceSkills: ['MR_CERTIFIED'],
      version: { increment: 1 },
    });
    // Nothing outside the competency contract is written.
    expect(lastUpdateData()).not.toHaveProperty('organizationId');
    expect(lastUpdateData()).not.toHaveProperty('name');
    expect(lastUpdateData()).not.toHaveProperty('unitId');
  });

  it('leaves omitted competency fields untouched', async () => {
    await service.update(
      PERSONNEL_ID,
      { skills: ['CT'], version: 7 },
      actor.userId,
      actor.organizationId,
    );

    const data = lastUpdateData();
    expect(data.skills).toEqual(['CT']);
    expect(data).not.toHaveProperty('deviceSkills');
  });

  it('treats an explicit empty array as a real release (no silent no-op)', async () => {
    await service.update(
      PERSONNEL_ID,
      { skills: [], deviceSkills: [], version: 7 },
      actor.userId,
      actor.organizationId,
    );

    const data = lastUpdateData();
    expect(data.skills).toEqual([]);
    expect(data.deviceSkills).toEqual([]);
  });

  it('ignores a client-supplied organizationId (cross-tenant move impossible)', async () => {
    await service.update(
      PERSONNEL_ID,
      { skills: ['CT'], organizationId: OTHER_ORG, version: 7 },
      actor.userId,
      actor.organizationId,
    );

    expect(lastUpdateData()).not.toHaveProperty('organizationId');
  });

  it('denies a caller from another organization before writing', async () => {
    await expect(
      service.update(
        PERSONNEL_ID,
        { skills: ['CT'], version: 7 },
        actor.userId,
        OTHER_ORG,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.personnel.update).not.toHaveBeenCalled();
  });

  it('returns 404 for a missing person without writing', async () => {
    prisma.personnel.findUnique.mockResolvedValue(null);

    await expect(
      service.update(
        PERSONNEL_ID,
        { skills: ['CT'], version: 7 },
        actor.userId,
        actor.organizationId,
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.personnel.update).not.toHaveBeenCalled();
  });

  it('audits the update and broadcasts it on success', async () => {
    await service.update(
      PERSONNEL_ID,
      { skills: ['CT'], deviceSkills: ['MR_CERTIFIED'], version: 7 },
      actor.userId,
      actor.organizationId,
    );

    expect(audit.log).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: actor.userId,
        action: AuditAction.UPDATE,
        entityType: 'personnel',
        entityId: PERSONNEL_ID,
      }),
    );
    expect(gateway.broadcastPersonnelUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'updated',
        personnelId: PERSONNEL_ID,
        personnelName: 'Ali Veli',
        unitId: UNIT_A,
        organizationId: ORG,
        updatedBy: actor.userId,
      }),
    );
  });
});
