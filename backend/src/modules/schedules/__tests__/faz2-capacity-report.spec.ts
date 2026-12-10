/**
 * Faz 2 — read-only capacity / coverage report.
 *
 * These tests pin the REPORT layer only: the authoritative coverage numbers are
 * injected as a CoverageResult, and the service must enrich them with tier,
 * per-person and competency metrics WITHOUT inventing personnel or skills.
 */
import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import { NotFoundException } from '@nestjs/common';
import {
  ScheduleCapacityService,
  assignmentHours,
  weeksTouched,
  normalizeTier,
} from '../services/schedule-capacity.service';
import type { ScheduleCoverageService } from '../services/schedule-coverage.service';
import type {
  CoverageLine,
  CoverageResult,
} from '../domain/coverage/coverage-types';
import type { PrismaService } from '../../../prisma.service';

function line(
  personnelType: string,
  required: number,
  assigned: number,
): CoverageLine {
  return {
    key: `${personnelType}:${required}:${assigned}`,
    date: '2026-06-01',
    shiftType: 'day',
    personnelType,
    deviceId: 'dev-1',
    deviceName: 'Cihaz-1',
    required,
    assigned,
    shortfall: Math.max(required - assigned, 0),
  };
}

// Insufficient capacity: 15 required, only 2 filled.
function coverageResult(): CoverageResult {
  const lines = [
    ...Array.from({ length: 10 }, (_, i) =>
      line('technician', 1, i < 2 ? 1 : 0),
    ),
    ...Array.from({ length: 5 }, () => line('assistant_technician', 1, 0)),
  ];
  return {
    lines,
    underCoverage: lines.filter((l) => l.shortfall > 0),
    requiredSlots: 15,
    assignedSlots: 2,
    coveragePercent: 13,
    allCovered: false,
    uncoveredDates: ['2026-06-01'],
  };
}

const SCHEDULE = {
  id: 's-1',
  unitId: 'u-1',
  year: 2026,
  month: 6,
  status: 'draft',
};

const PERSONNEL = [
  {
    id: 'p-1',
    name: 'Ali Teknisyen',
    role: 'technician',
    skills: ['MR_CERTIFIED'],
    deviceSkills: [],
    maxWeeklyHours: 40,
    version: 3,
  },
  {
    id: 'p-2',
    name: 'Veli Teknisyen',
    role: 'senior_technician',
    skills: [],
    deviceSkills: [],
    maxWeeklyHours: 40,
    version: 1,
  },
  {
    id: 'p-3',
    name: 'Ayşe Asistan',
    role: 'assistant_technician',
    skills: [],
    deviceSkills: [],
    maxWeeklyHours: 40,
    version: 1,
  },
];

const ASSIGNMENTS = [
  {
    personnelId: 'p-1',
    shiftType: 'day',
    startTime: '08:00',
    endTime: '20:00',
  }, // 12h
  {
    personnelId: 'p-1',
    shiftType: 'night',
    startTime: '20:00',
    endTime: '08:00',
  }, // 12h overnight
  {
    personnelId: 'p-2',
    shiftType: 'off',
    startTime: '00:00',
    endTime: '00:00',
  }, // ignored
];

const DEVICES = [
  { requiredSkills: ['MR_CERTIFIED'] },
  { requiredSkills: ['MR_CERTIFIED', 'CT_CERTIFIED'] },
];

function buildService(schedule: unknown = SCHEDULE) {
  const prisma = {
    schedule: { findUnique: vi.fn().mockResolvedValue(schedule) },
    personnel: { findMany: vi.fn().mockResolvedValue(PERSONNEL) },
    assignment: { findMany: vi.fn().mockResolvedValue(ASSIGNMENTS) },
    device: { findMany: vi.fn().mockResolvedValue(DEVICES) },
  } as unknown as PrismaService;
  const coverage = {
    evaluateScheduleCoverage: vi.fn().mockResolvedValue(coverageResult()),
  } as unknown as ScheduleCoverageService;
  return new ScheduleCapacityService(prisma, coverage);
}

describe('Faz 2 — ScheduleCapacityService pure helpers', () => {
  it('normalizes operational roles into tiers', () => {
    expect(normalizeTier('technician')).toBe('technician');
    expect(normalizeTier('senior_technician')).toBe('technician');
    expect(normalizeTier('technician_x')).toBe('technician');
    expect(normalizeTier('assistant_technician')).toBe('assistant_technician');
    expect(normalizeTier('assistant')).toBe('assistant_technician');
    expect(normalizeTier('supervisor')).toBe('supervisor');
    expect(normalizeTier('')).toBe('technician');
  });

  it('computes assignment hours including overnight and guards bad input', () => {
    expect(assignmentHours('08:00', '20:00')).toBe(12);
    expect(assignmentHours('20:00', '08:00')).toBe(12); // crosses midnight
    expect(assignmentHours('09:30', '17:00')).toBe(7.5);
    expect(assignmentHours('bad', '20:00')).toBe(0);
    expect(assignmentHours(undefined, '20:00')).toBe(0);
  });

  it('counts the distinct weeks a month touches', () => {
    expect(weeksTouched(2026, 6)).toBe(5); // June 2026 starts Monday
    expect(weeksTouched(2026, 12)).toBe(5);
  });
});

describe('Faz 2 — ScheduleCapacityService report', () => {
  it('uses the authoritative coverage result for required/filled/empty', async () => {
    const report = await buildService().getCapacityReport('s-1');

    expect(report.totals.requiredSlots).toBe(15);
    expect(report.totals.filledSlots).toBe(2);
    expect(report.totals.emptySlots).toBe(13);
    expect(report.totals.coveragePercent).toBe(13);

    const tech = report.tiers.find((t) => t.personnelType === 'technician');
    expect(tech).toBeDefined();
    expect(tech!.personnelCount).toBe(2);
    expect(tech!.requiredSlots).toBe(10);
    expect(tech!.filledSlots).toBe(2);
    expect(tech!.emptySlots).toBe(8);

    const assistant = report.tiers.find(
      (t) => t.personnelType === 'assistant_technician',
    );
    expect(assistant!.personnelCount).toBe(1);
    expect(assistant!.requiredSlots).toBe(5);
    expect(assistant!.filledSlots).toBe(0);
    expect(assistant!.emptySlots).toBe(5);
  });

  it('aggregates per-person shifts/hours and ignores non-working shifts', async () => {
    const report = await buildService().getCapacityReport('s-1');

    const ali = report.personnel.find((p) => p.personnelId === 'p-1')!;
    expect(ali.assignedShifts).toBe(2);
    expect(ali.assignedHours).toBe(24);
    expect(ali.hasCompetencyData).toBe(true);
    // Faz 4 — the report exposes the raw competency fields + lock version so the
    // editor can update exactly what coverage reads, without guessing.
    expect(ali.skills).toEqual(['MR_CERTIFIED']);
    expect(ali.deviceSkills).toEqual([]);
    expect(ali.version).toBe(3);

    const veli = report.personnel.find((p) => p.personnelId === 'p-2')!;
    expect(veli.assignedShifts).toBe(0); // 'off' shift ignored
    expect(veli.hasCompetencyData).toBe(false);

    const ayse = report.personnel.find((p) => p.personnelId === 'p-3')!;
    expect(ayse.personnelType).toBe('assistant_technician');
    expect(ayse.hasCompetencyData).toBe(false);
  });

  it('computes nominal tier capacity and utilisation without inventing hours', async () => {
    const report = await buildService().getCapacityReport('s-1');
    const tech = report.tiers.find((t) => t.personnelType === 'technician')!;

    // 2 technicians × 40h × 5 weeks = 400h nominal capacity.
    expect(tech.capacityHours).toBe(400);
    expect(tech.assignedHours).toBe(24);
    expect(tech.assignedShifts).toBe(2);
    expect(tech.utilizationPercent).toBe(6); // round(24 / 400 * 100)

    const assistant = report.tiers.find(
      (t) => t.personnelType === 'assistant_technician',
    )!;
    expect(assistant.capacityHours).toBe(200);
    expect(assistant.assignedHours).toBe(0);
    expect(assistant.utilizationPercent).toBe(0);
  });

  it('reports device competency requirements vs actual holders (no auto-assignment)', async () => {
    const report = await buildService().getCapacityReport('s-1');
    const mr = report.competency.deviceRequirements.find(
      (r) => r.skill === 'MR_CERTIFIED',
    )!;
    expect(mr.requiredByDeviceCount).toBe(2);
    expect(mr.personnelWithSkillCount).toBe(1); // only Ali

    const ct = report.competency.deviceRequirements.find(
      (r) => r.skill === 'CT_CERTIFIED',
    )!;
    expect(ct.requiredByDeviceCount).toBe(1);
    expect(ct.personnelWithSkillCount).toBe(0);

    expect(report.competency.personnelWithCompetencyData).toBe(1);
    expect(report.competency.personnelWithoutCompetencyData).toBe(2);
  });

  it('surfaces the capacity gap so the dashboard can show "eksik kadro"', async () => {
    const report = await buildService().getCapacityReport('s-1');
    const emptyTotal = report.tiers.reduce((sum, t) => sum + t.emptySlots, 0);
    expect(emptyTotal).toBe(13);
    expect(report.totals.emptySlots).toBe(13);
  });

  it('throws NotFound for a missing schedule', async () => {
    const svc = buildService(null);
    await expect(svc.getCapacityReport('missing')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
