import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { ConflictException } from '@nestjs/common';
import { ConstraintEngine } from '../domain/constraints/constraint-engine';
import type {
  PersonnelInfo,
  DeviceInfo,
  PersonnelLookup,
  DeviceLookup,
  ShiftTemplateLookup,
  GroupLookup,
} from '../domain/constraints/constraint.interface';
import { Assignment } from '../domain/entities/assignment.entity';
import { AssignmentCollection } from '../domain/entities/assignment-collection';
import { Schedule } from '../domain/aggregates/schedule.aggregate';
import { ScheduleValidationService } from '../schedule-validation.service';
import { ScheduleApplicationService } from '../schedule-application.service';
import { PrismaScheduleRepository } from '../infrastructure/prisma-schedule.repository';
import { DistributedLockService } from '../../../infrastructure/distributed-lock.service';
import { PrismaService } from '../../../prisma.service';

/**
 * Faz 6 — unqualified assignment gate (device competency).
 *
 * A device may declare required skills. Assignment must be refused when the
 * person holds NONE of them, using the single authoritative ANY-semantics rule
 * the optimizer also uses. The refusal is BLOCKING and non-overridable, and it
 * must happen before any row is written — never a "phantom" assignment.
 *
 * Everything below is driven by the REAL ConstraintEngine / hard constraints;
 * only Prisma and the aggregate repository are doubles. No production code is
 * changed.
 */

const UNIT_ID = 'u-1';
const PERSON_ID = 'p-1';
const DEVICE_ID = 'dev-1';
const DATE = '2026-08-10'; // Monday

function person(overrides: Partial<PersonnelInfo> = {}): PersonnelInfo {
  return {
    id: PERSON_ID,
    name: 'Ali Teknisyen',
    isActive: true,
    employmentStatus: 'active',
    unitId: UNIT_ID,
    groupId: null,
    role: 'technician',
    skills: [],
    deviceSkills: [],
    nightShiftEligible: true,
    offDays: [],
    maxWeeklyHours: 40,
    ...overrides,
  };
}

function device(overrides: Partial<DeviceInfo> = {}): DeviceInfo {
  return {
    id: DEVICE_ID,
    code: 'MR-1',
    name: 'MR-1',
    unitId: UNIT_ID,
    mode: 'shared',
    requiredSkills: ['MR_CERTIFIED'],
    workDays: [1, 2, 3, 4, 5],
    isActive: true,
    ...overrides,
  };
}

function lookups(p: PersonnelInfo = person(), d: DeviceInfo = device()) {
  const personnel: PersonnelLookup = {
    findById: (id) => (id === p.id ? p : undefined),
    all: () => [p],
  };
  const devices: DeviceLookup = {
    findById: (id) => (id === d.id ? d : undefined),
  };
  const templates: ShiftTemplateLookup = { findById: () => undefined };
  const groups: GroupLookup = { findById: () => undefined };
  return { personnel, devices, templates, groups };
}

function assignment(overrides: Record<string, unknown> = {}) {
  return Assignment.create({
    scheduleId: 's-1',
    personnelId: PERSON_ID,
    deviceId: DEVICE_ID,
    unitId: UNIT_ID,
    kind: 'device',
    date: DATE,
    shiftType: 'day',
    startTime: '08:00',
    endTime: '16:00',
    personnelType: 'technician',
    ...overrides,
  });
}

function engineReport(
  personOverrides: Partial<PersonnelInfo> = {},
  deviceOverrides: Partial<DeviceInfo> = {},
  assignmentOverrides: Record<string, unknown> = {},
) {
  const l = lookups(person(personOverrides), device(deviceOverrides));
  return new ConstraintEngine().validate(
    assignment(assignmentOverrides),
    new AssignmentCollection(),
    l.personnel,
    l.devices,
    new Set(),
    new Set(),
    l.templates,
    l.groups,
    new Map(),
  );
}

function competencyViolations(report: ReturnType<typeof engineReport>) {
  return report.violations.filter(
    (v) => v.rule === 'PERSON_DEVICE_NOT_ALLOWED',
  );
}

const ADD_PARAMS = {
  personnelId: PERSON_ID,
  deviceId: DEVICE_ID,
  unitId: UNIT_ID,
  kind: 'device',
  date: DATE,
  shiftType: 'day',
  startTime: '08:00',
  endTime: '16:00',
  personnelType: 'technician',
};

describe('Faz 6 — unqualified assignment is refused and never persisted', () => {
  describe('real constraint engine — ANY-of device competency', () => {
    it('blocks a person who holds none of the required device skills', () => {
      const report = engineReport();

      const violations = competencyViolations(report);
      expect(violations).toHaveLength(1);
      expect(violations[0]).toMatchObject({
        rule: 'PERSON_DEVICE_NOT_ALLOWED',
        severity: 'BLOCKING',
        isOverrideAllowed: false,
      });
      expect(violations[0].message).toContain('Ali Teknisyen');
      expect(violations[0].message).toContain('MR-1');
      expect(report.hasBlocking).toBe(true);
    });

    it('accepts a holder whose deviceSkills include the required skill', () => {
      const report = engineReport({ deviceSkills: ['MR_CERTIFIED'] });

      expect(competencyViolations(report)).toHaveLength(0);
      expect(report.hasBlocking).toBe(false);
    });

    it('accepts a holder whose general skills include the required skill', () => {
      const report = engineReport(
        {
          skills: ['CT'],
          deviceSkills: [],
        },
        {
          requiredSkills: ['MR_CERTIFIED', 'CT'],
        },
      );

      // ANY semantics: one matching required skill is enough, matching the
      // optimizer's eligibility rule. No phantom "must hold ALL" violation.
      expect(competencyViolations(report)).toHaveLength(0);
      expect(report.hasBlocking).toBe(false);
    });

    it('does not invent a competency requirement when the device declares none', () => {
      const report = engineReport({}, { requiredSkills: [] });

      expect(competencyViolations(report)).toHaveLength(0);
      expect(report.hasBlocking).toBe(false);
    });
  });

  describe('real validation service — competencies are loaded, not assumed', () => {
    function buildValidationService(p: PersonnelInfo, d: DeviceInfo) {
      const prisma = {
        assignment: { findMany: vi.fn().mockResolvedValue([]) },
        personnel: { findMany: vi.fn().mockResolvedValue([p]) },
        device: { findMany: vi.fn().mockResolvedValue([d]) },
        personShiftTemplate: { findMany: vi.fn().mockResolvedValue([]) },
        personnelGroup: { findMany: vi.fn().mockResolvedValue([]) },
        holiday: { findMany: vi.fn().mockResolvedValue([]) },
        deviceOffDate: { findMany: vi.fn().mockResolvedValue([]) },
      };
      const service = new ScheduleValidationService(
        prisma as unknown as PrismaService,
        undefined,
        undefined,
      );
      return { service, prisma };
    }

    it('returns a blocking PERSON_DEVICE_NOT_ALLOWED for an unqualified person', async () => {
      const { service, prisma } = buildValidationService(person(), device());

      const report = await service.validateAssignment('s-1', ADD_PARAMS);

      expect(prisma.personnel.findMany).toHaveBeenCalledWith({
        where: { unitId: UNIT_ID, isActive: true },
      });
      expect(prisma.device.findMany).toHaveBeenCalledWith({
        where: { unitId: UNIT_ID, isActive: true },
      });
      expect(report.hasBlocking).toBe(true);
      // Exact single violation: the real engine produced no phantom rows.
      expect(report.violations.map((v) => v.rule)).toEqual([
        'PERSON_DEVICE_NOT_ALLOWED',
      ]);
      expect(report.violations[0]).toMatchObject({
        severity: 'BLOCKING',
        isOverrideAllowed: false,
      });
    });

    it('returns a clean report for a qualified person', async () => {
      const { service } = buildValidationService(
        person({ skills: ['MR_CERTIFIED'] }),
        device(),
      );

      const report = await service.validateAssignment('s-1', ADD_PARAMS);

      expect(report.hasBlocking).toBe(false);
      expect(report.violations).toEqual([]);
    });
  });

  describe('application boundary — refuses before any write', () => {
    function buildService(
      validationReport: ReturnType<typeof engineReport>,
      schedule: Schedule,
    ) {
      const repo = {
        findById: vi.fn().mockResolvedValue(schedule),
        save: vi.fn().mockResolvedValue(undefined),
      };
      const validation = {
        validateAssignment: vi.fn().mockResolvedValue(validationReport),
        validateWithOverride: vi.fn(),
      };
      const lock = {
        withLock: vi.fn((_key: string, fn: () => Promise<unknown>) => fn()),
      };
      const redis = {
        get: vi.fn().mockResolvedValue(null),
        set: vi.fn().mockResolvedValue('OK'),
      };
      const service = new ScheduleApplicationService(
        repo as unknown as PrismaScheduleRepository,
        validation as unknown as ScheduleValidationService,
        lock as unknown as DistributedLockService,
        redis as never,
      );
      return { service, repo, validation };
    }

    function draft(): Schedule {
      return Schedule.create({
        unitId: UNIT_ID,
        month: 8,
        year: 2026,
        createdById: 'user-1',
      });
    }

    it('throws 409 with the real competency violation and writes no row', async () => {
      const schedule = draft();
      const { service, repo, validation } = buildService(
        engineReport(),
        schedule,
      );

      const err: unknown = await service
        .addAssignment('s-1', ADD_PARAMS, 'user-1')
        .catch((e: unknown) => e);

      expect(validation.validateAssignment).toHaveBeenCalledTimes(1);
      expect(err).toBeInstanceOf(ConflictException);
      expect((err as ConflictException).getStatus()).toBe(409);

      const response = (err as ConflictException).getResponse() as {
        hasBlocking?: boolean;
        canOverride?: boolean;
        violations?: Array<{
          rule: string;
          severity: string;
          isOverrideAllowed: boolean;
        }>;
      };
      expect(response.hasBlocking).toBe(true);
      expect(response.canOverride).toBe(false);
      const competency = response.violations?.filter(
        (v) => v.rule === 'PERSON_DEVICE_NOT_ALLOWED',
      );
      expect(competency).toHaveLength(1);
      expect(competency?.[0]).toMatchObject({
        severity: 'BLOCKING',
        isOverrideAllowed: false,
      });

      // No phantom row: neither the aggregate nor the repository was mutated.
      expect(repo.save).not.toHaveBeenCalled();
      expect(schedule.totalAssignments).toBe(0);
    });

    it('persists exactly one row when the person is qualified', async () => {
      const schedule = draft();
      const clean = engineReport({ skills: ['MR_CERTIFIED'] });
      expect(clean.violations).toEqual([]);
      const { service, repo } = buildService(clean, schedule);

      await service.addAssignment('s-1', ADD_PARAMS, 'user-1');

      expect(repo.save).toHaveBeenCalledTimes(1);
      const saved = repo.save.mock.calls[0][0] as Schedule;
      expect(saved.totalAssignments).toBe(1);
      expect(saved.assignments.all[0].deviceId?.value).toBe(DEVICE_ID);
    });

    it('refuses an update that would move a person onto an unqualified device', async () => {
      const schedule = draft();
      const existing = schedule.addAssignment(
        {
          personnelId: PERSON_ID,
          deviceId: 'dev-basic',
          unitId: UNIT_ID,
          kind: 'device',
          date: DATE,
          shiftType: 'day',
          startTime: '08:00',
          endTime: '16:00',
        },
        'user-1',
      );
      const { service, repo, validation } = buildService(
        engineReport(),
        schedule,
      );

      const err: unknown = await service
        .updateAssignment('s-1', existing.id, { deviceId: DEVICE_ID }, 'user-1')
        .catch((e: unknown) => e);

      expect(err).toBeInstanceOf(ConflictException);
      expect(validation.validateAssignment).toHaveBeenCalledTimes(1);
      const [, params, excludeId] = validation.validateAssignment.mock
        .calls[0] as [string, { deviceId: string }, string];
      expect(params.deviceId).toBe(DEVICE_ID);
      expect(excludeId).toBe(existing.id);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });
});
