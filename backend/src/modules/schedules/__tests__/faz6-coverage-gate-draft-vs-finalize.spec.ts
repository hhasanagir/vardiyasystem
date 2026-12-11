import 'reflect-metadata';
import { describe, it, expect, vi, type Mock } from 'vitest';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { ScheduleValidationService } from '../schedule-validation.service';
import { SchedulesWorkflowService } from '../schedules-workflow.service';
import { ScheduleAutoGeneratorService } from '../schedule-auto-generator.service';
import { ScheduleCoverageService } from '../services/schedule-coverage.service';
import { PrismaService } from '../../../prisma.service';
import { AuditLogService } from '../../audit-log/audit-log.service';
import { NotificationEventService } from '../../notifications/notification-event.service';
import { ScheduleGateway } from '../../websocket/schedule.gateway';
import { SkillService } from '../../skills/skill.service';
import { PersonnelAvailabilityService } from '../services/personnel-availability.service';
import type {
  CoverageLine,
  CoverageResult,
} from '../domain/coverage/coverage-types';
import { ConflictCode } from '../domain/models/conflict';

/**
 * Faz 6 — coverage gate: draft vs finalize.
 *
 * The single authoritative CoverageEngine result drives three different
 * policies:
 *  - a partial DRAFT apply persists the fillable rows and reports the gap,
 *  - the /validate endpoint blocks with a non-overridable COVERAGE_MISSING,
 *  - publish refuses BEFORE any write.
 *
 * These tests pin that split with the EXACT same under-coverage result, and use
 * the real ScheduleCoverageService conflict builder so the finalize verdict is
 * never a divergent/phantom shape.
 */

const SCHEDULE_ID = 's-1';
const UNIT_ID = 'unit-1';
const ORG_ID = 'org-1';

function underLine(overrides: Partial<CoverageLine> = {}): CoverageLine {
  return {
    key: 'd-1|2026-06-15|day|technician',
    date: '2026-06-15',
    shiftType: 'day',
    personnelType: 'technician',
    deviceId: 'd-1',
    deviceName: 'MR-1',
    required: 1,
    assigned: 0,
    shortfall: 1,
    ...overrides,
  };
}

function underCoverage(
  overrides: Partial<CoverageResult> = {},
): CoverageResult {
  const line = underLine();
  return {
    lines: [line],
    underCoverage: [line],
    requiredSlots: 22,
    assignedSlots: 21,
    coveragePercent: 95.45,
    allCovered: false,
    uncoveredDates: ['2026-06-15'],
    ...overrides,
  };
}

function fullCoverage(overrides: Partial<CoverageResult> = {}): CoverageResult {
  return {
    lines: [],
    underCoverage: [],
    requiredSlots: 22,
    assignedSlots: 22,
    coveragePercent: 100,
    allCovered: true,
    uncoveredDates: [],
    ...overrides,
  };
}

type CoverageStub = {
  evaluateScheduleCoverage: Mock<(input: unknown) => Promise<CoverageResult>>;
};

function coverageStub(result: CoverageResult): CoverageStub {
  return { evaluateScheduleCoverage: vi.fn(() => Promise.resolve(result)) };
}

const CANDIDATE = {
  personnelId: 'p-1',
  deviceId: 'd-1',
  date: '2026-06-15',
  shiftType: 'day',
  startTime: '08:00',
  endTime: '16:00',
  personnelType: 'technician',
};

const ACTOR = {
  id: 'u-1',
  role: 'field_supervisor',
  unitId: UNIT_ID,
  organizationId: ORG_ID,
  rbacRoles: [] as string[],
};

const DRAFT_ROW = {
  id: SCHEDULE_ID,
  unitId: UNIT_ID,
  status: 'draft',
  version: 3,
  year: 2026,
  month: 6,
  unit: { organizationId: ORG_ID, name: 'Unit 1' },
  assignments: [],
};

const PUBLISH_ROW = {
  id: SCHEDULE_ID,
  unitId: UNIT_ID,
  status: 'approved',
  version: 8,
  year: 2026,
  month: 6,
  unit: { organizationId: ORG_ID, name: 'Unit 1' },
  approval: { submittedBy: 'submitter-1' },
  assignments: [],
};

function buildGenerator(coverage: CoverageStub) {
  const txCreateMany = vi.fn(() => Promise.resolve({ count: 1 }));
  const txUpdateMany = vi.fn(() => Promise.resolve({ count: 1 }));

  const prisma = {
    schedule: { findUnique: vi.fn(() => Promise.resolve({ ...DRAFT_ROW })) },
    assignment: { findMany: vi.fn(() => Promise.resolve([])) },
    $transaction: vi.fn((fn: (client: unknown) => Promise<unknown>) =>
      Promise.resolve(
        fn({
          assignment: {
            createMany: txCreateMany,
            findMany: vi.fn(() => Promise.resolve([])),
          },
          schedule: { updateMany: txUpdateMany },
          scheduleSnapshot: {
            findFirst: vi.fn(() => Promise.resolve(null)),
            create: vi.fn(() => Promise.resolve({})),
          },
        }),
      ),
    ),
  };
  const validation = {
    validateAssignment: vi.fn(() =>
      Promise.resolve({ hasBlocking: false, violations: [] }),
    ),
    validateAssignmentsBatch: vi.fn((_id: string, candidates: unknown[]) =>
      candidates.map(() => ({ hasBlocking: false, violations: [] })),
    ),
  };
  const scope = { canAccessUnit: vi.fn(() => Promise.resolve(true)) };

  const service = new ScheduleAutoGeneratorService(
    prisma as unknown as ConstructorParameters<
      typeof ScheduleAutoGeneratorService
    >[0],
    validation as unknown as ConstructorParameters<
      typeof ScheduleAutoGeneratorService
    >[1],
    scope as unknown as ConstructorParameters<
      typeof ScheduleAutoGeneratorService
    >[2],
    undefined,
    coverage as unknown as ConstructorParameters<
      typeof ScheduleAutoGeneratorService
    >[4],
  );

  return { service, prisma, txCreateMany };
}

function buildValidation(coverage: CoverageResult) {
  const real = new ScheduleCoverageService(
    {} as unknown as PrismaService,
    undefined,
  );
  const spy = vi
    .spyOn(real, 'evaluateScheduleCoverage')
    .mockResolvedValue(coverage);

  const prisma = {
    schedule: { findUnique: vi.fn(() => Promise.resolve({ ...DRAFT_ROW })) },
    personnel: { findMany: vi.fn(() => Promise.resolve([])) },
    device: { findMany: vi.fn(() => Promise.resolve([])) },
    personShiftTemplate: { findMany: vi.fn(() => Promise.resolve([])) },
    personnelGroup: { findMany: vi.fn(() => Promise.resolve([])) },
    holiday: { findMany: vi.fn(() => Promise.resolve([])) },
    deviceOffDate: { findMany: vi.fn(() => Promise.resolve([])) },
  };

  const service = new ScheduleValidationService(
    prisma as unknown as PrismaService,
    undefined,
    real,
  );

  return { service, real, spy };
}

function buildWorkflow(coverage: CoverageResult) {
  const updated = { ...PUBLISH_ROW, status: 'published', version: 9 };
  const tx = {
    schedule: {
      updateMany: vi.fn(() => Promise.resolve({ count: 1 })),
      findUnique: vi.fn(() => Promise.resolve(updated)),
    },
    scheduleApproval: { upsert: vi.fn(() => Promise.resolve({})) },
    scheduleSnapshot: {
      findFirst: vi.fn(() => Promise.resolve(null)),
      create: vi.fn(() => Promise.resolve({})),
    },
  };

  const prisma = {
    schedule: { findUnique: vi.fn(() => Promise.resolve({ ...PUBLISH_ROW })) },
    personnel: {
      findMany: vi.fn(() => Promise.resolve([] as { id: string }[])),
    },
    assignment: { findMany: vi.fn(() => Promise.resolve([])) },
    $transaction: vi.fn((fn: (client: typeof tx) => Promise<unknown>) =>
      Promise.resolve(fn(tx)),
    ),
  };
  const audit = { log: vi.fn(() => Promise.resolve(undefined)) };
  const notification = {
    scheduleSubmitted: vi.fn(),
    scheduleApproved: vi.fn(),
    scheduleRejected: vi.fn(),
    schedulePublished: vi.fn(),
  };
  const gateway = {
    broadcastAlertUpdate: vi.fn(() => Promise.resolve(undefined)),
  };
  const skill = {
    validateAssignments: vi.fn(() =>
      Promise.resolve({ valid: true, errors: [] }),
    ),
  };
  const availability = {
    resolveMonthBlockedDates: vi.fn(() =>
      Promise.resolve(new Map<string, Set<string>>()),
    ),
  };
  const stub = coverageStub(coverage);

  const service = new SchedulesWorkflowService(
    prisma as unknown as PrismaService,
    audit as unknown as AuditLogService,
    notification as unknown as NotificationEventService,
    gateway as unknown as ScheduleGateway,
    skill as unknown as SkillService,
    availability as unknown as PersonnelAvailabilityService,
    stub as unknown as ScheduleCoverageService,
  );

  return { service, prisma, tx, coverageStub: stub };
}

const USER = {
  id: 'director-1',
  email: 'director@example.com',
  name: 'Director',
  role: 'imaging_director',
  organizationId: ORG_ID,
};

describe('Faz 6 — coverage gate: partial draft vs finalize', () => {
  describe('draft apply keeps the partial plan and reports the shortfall', () => {
    it('persists fillable rows and returns the gap instead of blocking', async () => {
      const coverage = coverageStub(underCoverage());
      const { service, prisma, txCreateMany } = buildGenerator(coverage);

      const result = await service.apply(
        {
          scheduleId: SCHEDULE_ID,
          assignments: [CANDIDATE],
        } as unknown as Parameters<ScheduleAutoGeneratorService['apply']>[0],
        ACTOR.id,
        ACTOR,
      );

      expect(result).toMatchObject({
        created: 1,
        skipped: 0,
        partial: true,
        coverage: {
          requiredSlots: 22,
          assignedSlots: 21,
          underCoveredSlots: 1,
        },
      });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(txCreateMany).toHaveBeenCalledTimes(1);
    });

    it('still honours an explicit full-coverage requirement', async () => {
      const coverage = coverageStub(underCoverage());
      const { service, prisma } = buildGenerator(coverage);

      const err: unknown = await service
        .apply(
          {
            scheduleId: SCHEDULE_ID,
            assignments: [CANDIDATE],
            requireFullCoverage: true,
          } as unknown as Parameters<ScheduleAutoGeneratorService['apply']>[0],
          ACTOR.id,
          ACTOR,
        )
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(ConflictException);
      expect((err as ConflictException).getStatus()).toBe(409);
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('validate blocks the same under-coverage as a hard COVERAGE_MISSING', () => {
    it('marks the schedule invalid with a non-overridable coverage conflict', async () => {
      const { service } = buildValidation(underCoverage());

      const result = await service.validateSchedule(SCHEDULE_ID);

      expect(result.valid).toBe(false);
      expect(result.hardViolations.byCode.COVERAGE_MISSING).toBe(1);
      expect(result.hardViolations.total).toBe(1);

      const conflict = result.hardViolations.conflicts[0];
      expect(conflict.code).toBe(ConflictCode.COVERAGE_MISSING);
      expect(conflict.severity).toBe('ERROR');
      expect(conflict.isHardConstraint).toBe(true);
      expect(conflict.isOverridable).toBe(false);
      expect(conflict.context).toMatchObject({
        deviceId: 'd-1',
        deviceName: 'MR-1',
        date: '2026-06-15',
        shiftType: 'day',
        shortfall: 1,
        personnelType: 'technician',
      });
    });

    it('reflects the authoritative coverage metrics on the result', async () => {
      const { service } = buildValidation(underCoverage());

      const result = await service.validateSchedule(SCHEDULE_ID);

      expect(result.coverage).toMatchObject({
        totalSlots: 22,
        filledSlots: 21,
        coveragePercent: 95.45,
        uncoveredDates: ['2026-06-15'],
      });
      expect(result.coverage.byUnit[UNIT_ID]).toEqual({
        total: 22,
        filled: 21,
        percent: 95.45,
      });
      expect(result.warnings.join(' ')).toContain('Minimum kadro eksik');
    });

    it('passes cleanly when the plan is fully covered', async () => {
      const { service } = buildValidation(fullCoverage());

      const result = await service.validateSchedule(SCHEDULE_ID);

      expect(result.valid).toBe(true);
      expect(result.hardViolations.total).toBe(0);
      expect(result.hardViolations.byCode.COVERAGE_MISSING).toBeUndefined();
      expect(result.coverage).toMatchObject({
        totalSlots: 22,
        filledSlots: 22,
        coveragePercent: 100,
        uncoveredDates: [],
      });
    });
  });

  describe('the finalize conflict builder never fabricates rows', () => {
    it('returns an empty conflict list for a fully covered result', () => {
      const real = new ScheduleCoverageService(
        {} as unknown as PrismaService,
        undefined,
      );

      expect(real.buildCoverageConflicts(fullCoverage())).toEqual([]);
    });

    it('emits exactly one conflict per under-covered line', () => {
      const real = new ScheduleCoverageService(
        {} as unknown as PrismaService,
        undefined,
      );
      const lines = [
        underLine({
          key: 'a|2026-06-15|day|technician',
          deviceId: 'a',
          deviceName: 'MR-1',
        }),
        underLine({
          key: 'b|2026-06-16|day|technician',
          deviceId: 'b',
          deviceName: 'CT-1',
          date: '2026-06-16',
        }),
      ];

      const conflicts = real.buildCoverageConflicts(
        underCoverage({
          lines,
          underCoverage: lines,
          requiredSlots: 2,
          assignedSlots: 0,
        }),
      );

      expect(conflicts).toHaveLength(lines.length);
      expect(conflicts.map((c) => c.context.deviceId)).toEqual(['a', 'b']);
      expect(
        conflicts.every((c) => c.code === ConflictCode.COVERAGE_MISSING),
      ).toBe(true);
      expect(conflicts.every((c) => c.isOverridable === false)).toBe(true);
    });
  });

  describe('publish refuses the same under-coverage before writing', () => {
    it('throws a blocking validation error without opening a transaction', async () => {
      const { service, prisma, coverageStub } = buildWorkflow(underCoverage());

      const err: unknown = await service
        .publish(SCHEDULE_ID, USER)
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(BadRequestException);
      const response = (err as BadRequestException).getResponse();
      expect(String((response as { message?: string }).message)).toContain(
        'Yayınlama engellendi',
      );
      expect(String((response as { message?: string }).message)).toContain(
        'minimum personel',
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(coverageStub.evaluateScheduleCoverage).toHaveBeenCalledWith({
        unitId: UNIT_ID,
        scheduleId: SCHEDULE_ID,
        year: 2026,
        month: 6,
      });
    });

    it('publishes a fully covered plan through the atomic transition', async () => {
      const { service, prisma, tx, coverageStub } =
        buildWorkflow(fullCoverage());

      const result = await service.publish(SCHEDULE_ID, USER);

      expect(result).toMatchObject({
        success: true,
        newStatus: 'published',
        version: 9,
      });
      expect(coverageStub.evaluateScheduleCoverage).toHaveBeenCalledTimes(1);
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(tx.schedule.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: SCHEDULE_ID, version: 8 } }),
      );
      expect(tx.scheduleSnapshot.create).toHaveBeenCalledTimes(1);
    });
  });
});
