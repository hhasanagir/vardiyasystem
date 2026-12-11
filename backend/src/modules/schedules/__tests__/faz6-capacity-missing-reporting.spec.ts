import 'reflect-metadata';
import { describe, it, expect, vi } from 'vitest';
import {
  ScheduleCapacityService,
  type ScheduleCapacityReport,
} from '../services/schedule-capacity.service';
import type { ScheduleCoverageService } from '../services/schedule-coverage.service';
import type {
  CoverageLine,
  CoverageResult,
} from '../domain/coverage/coverage-types';
import type { PrismaService } from '../../../prisma.service';

/**
 * Faz 6 — capacity reporting of missing / unqualified staffing.
 *
 * The capacity endpoint is read-only reporting layered on the authoritative
 * CoverageEngine. These tests pin the honesty of the report:
 *
 *   - an empty plan reports zero required/filled/empty and 100% (nothing to
 *     cover), never invented demand;
 *   - an under-covered plan reports the real gap per tier, and a tier with no
 *     nominal capacity reports `utilizationPercent: null` instead of a fake 0;
 *   - over-staffed lines never produce negative `emptySlots`/counts;
 *   - personnel without any skill on record are `hasCompetencyData: false` and
 *     a required skill nobody holds stays at `personnelWithSkillCount: 0` —
 *     holders are never fabricated;
 *   - non-canonical coverage tiers are surfaced instead of silently dropped.
 *
 * Only Prisma and the coverage service are doubles; the report logic under test
 * is the real `ScheduleCapacityService`. No production code is changed.
 */

interface PersonnelRow {
  id: string;
  name: string;
  role: string;
  skills: string[];
  deviceSkills: string[];
  maxWeeklyHours: number;
  version: number;
}

interface AssignmentRow {
  personnelId: string;
  shiftType: string;
  startTime: string;
  endTime: string;
}

const SCHEDULE = {
  id: 's-1',
  unitId: 'u-1',
  year: 2026,
  month: 6,
  status: 'draft',
};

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

function coverageResult(
  lines: CoverageLine[],
  overrides: Partial<CoverageResult> = {},
): CoverageResult {
  const requiredSlots =
    overrides.requiredSlots ?? lines.reduce((sum, l) => sum + l.required, 0);
  const assignedSlots =
    overrides.assignedSlots ?? lines.reduce((sum, l) => sum + l.assigned, 0);
  return {
    lines,
    underCoverage: lines.filter((l) => l.shortfall > 0),
    requiredSlots,
    assignedSlots,
    coveragePercent:
      overrides.coveragePercent ??
      (requiredSlots === 0
        ? 100
        : Math.round((assignedSlots / requiredSlots) * 100)),
    allCovered: overrides.allCovered ?? lines.every((l) => l.shortfall === 0),
    uncoveredDates: overrides.uncoveredDates ?? [],
  };
}

function person(
  overrides: Partial<PersonnelRow> & { id: string },
): PersonnelRow {
  return {
    name: overrides.id,
    role: 'technician',
    skills: [],
    deviceSkills: [],
    maxWeeklyHours: 40,
    version: 1,
    ...overrides,
  };
}

async function buildReport(opts: {
  schedule?: typeof SCHEDULE | null;
  coverage: CoverageResult;
  personnel?: PersonnelRow[];
  assignments?: AssignmentRow[];
  devices?: { requiredSkills: string[] }[];
}): Promise<ScheduleCapacityReport> {
  const prisma = {
    schedule: {
      findUnique: vi
        .fn()
        .mockResolvedValue(
          opts.schedule === undefined ? SCHEDULE : opts.schedule,
        ),
    },
    personnel: { findMany: vi.fn().mockResolvedValue(opts.personnel ?? []) },
    assignment: { findMany: vi.fn().mockResolvedValue(opts.assignments ?? []) },
    device: { findMany: vi.fn().mockResolvedValue(opts.devices ?? []) },
  } as unknown as PrismaService;
  const coverageService = {
    evaluateScheduleCoverage: vi.fn().mockResolvedValue(opts.coverage),
  } as unknown as ScheduleCoverageService;

  return new ScheduleCapacityService(prisma, coverageService).getCapacityReport(
    SCHEDULE.id,
  );
}

/** Every numeric count/tail in the report, labelled for a readable failure. */
function numericCounts(
  report: ScheduleCapacityReport,
): Array<[string, number]> {
  const counts: Array<[string, number]> = [
    ['totals.personnelCount', report.totals.personnelCount],
    ['totals.requiredSlots', report.totals.requiredSlots],
    ['totals.filledSlots', report.totals.filledSlots],
    ['totals.emptySlots', report.totals.emptySlots],
    ['totals.coveragePercent', report.totals.coveragePercent],
    ['totals.capacityHours', report.totals.capacityHours],
    ['totals.assignedHours', report.totals.assignedHours],
    ['totals.assignedShifts', report.totals.assignedShifts],
  ];
  for (const tier of report.tiers) {
    counts.push(
      [`${tier.personnelType}.personnelCount`, tier.personnelCount],
      [`${tier.personnelType}.requiredSlots`, tier.requiredSlots],
      [`${tier.personnelType}.filledSlots`, tier.filledSlots],
      [`${tier.personnelType}.emptySlots`, tier.emptySlots],
      [`${tier.personnelType}.coveragePercent`, tier.coveragePercent],
      [`${tier.personnelType}.capacityHours`, tier.capacityHours],
      [`${tier.personnelType}.assignedHours`, tier.assignedHours],
      [`${tier.personnelType}.assignedShifts`, tier.assignedShifts],
    );
  }
  for (const p of report.personnel) {
    counts.push(
      [`${p.personnelId}.maxWeeklyHours`, p.maxWeeklyHours],
      [`${p.personnelId}.assignedShifts`, p.assignedShifts],
      [`${p.personnelId}.assignedHours`, p.assignedHours],
    );
  }
  counts.push(
    [
      'competency.personnelWithCompetencyData',
      report.competency.personnelWithCompetencyData,
    ],
    [
      'competency.personnelWithoutCompetencyData',
      report.competency.personnelWithoutCompetencyData,
    ],
  );
  for (const req of report.competency.deviceRequirements) {
    counts.push(
      [
        `competency.${req.skill}.requiredByDeviceCount`,
        req.requiredByDeviceCount,
      ],
      [
        `competency.${req.skill}.personnelWithSkillCount`,
        req.personnelWithSkillCount,
      ],
    );
  }
  return counts;
}

describe('Faz 6 — capacity report: nothing is required, nothing is invented', () => {
  it('reports zero demand and full coverage for an empty plan', async () => {
    const report = await buildReport({ coverage: coverageResult([]) });

    expect(report.totals).toEqual({
      personnelCount: 0,
      requiredSlots: 0,
      filledSlots: 0,
      emptySlots: 0,
      coveragePercent: 100,
      capacityHours: 0,
      assignedHours: 0,
      assignedShifts: 0,
    });

    expect(report.tiers.map((t) => t.personnelType)).toEqual([
      'technician',
      'assistant_technician',
      'supervisor',
    ]);
    for (const tier of report.tiers) {
      expect(tier).toMatchObject({
        personnelCount: 0,
        requiredSlots: 0,
        filledSlots: 0,
        emptySlots: 0,
        coveragePercent: 100,
        capacityHours: 0,
        assignedHours: 0,
        assignedShifts: 0,
        // No nominal capacity → unknown utilisation, not a fabricated 0%.
        utilizationPercent: null,
      });
    }

    expect(report.competency).toEqual({
      deviceRequirements: [],
      personnelWithCompetencyData: 0,
      personnelWithoutCompetencyData: 0,
    });
  });

  it('reports unknown utilisation when a present person has zero nominal hours', async () => {
    const report = await buildReport({
      coverage: coverageResult([]),
      personnel: [person({ id: 'p-zero', maxWeeklyHours: 0 })],
    });

    const tech = report.tiers.find((t) => t.personnelType === 'technician')!;
    expect(tech.personnelCount).toBe(1);
    expect(tech.capacityHours).toBe(0);
    expect(tech.assignedHours).toBe(0);
    expect(tech.utilizationPercent).toBeNull();

    const only = report.personnel[0];
    expect(only.hasCompetencyData).toBe(false);
    expect(only.skills).toEqual([]);
    expect(only.deviceSkills).toEqual([]);
    expect(report.competency.personnelWithCompetencyData).toBe(0);
    expect(report.competency.personnelWithoutCompetencyData).toBe(1);
  });
});

describe('Faz 6 — capacity report: the missing staffing gap is reported truthfully', () => {
  // 3 empty technician slots, a half-filled assistant tier, and an over-staffed
  // supervisor line (2 filled for 1 required).
  const lines = [
    line('technician', 1, 0),
    line('technician', 1, 0),
    line('technician', 1, 0),
    line('assistant_technician', 2, 1),
    line('supervisor', 1, 2),
  ];

  it('derives per-tier emptySlots and coveragePercent from coverage lines', async () => {
    const report = await buildReport({ coverage: coverageResult(lines) });

    const tech = report.tiers.find((t) => t.personnelType === 'technician')!;
    expect(tech).toMatchObject({
      requiredSlots: 3,
      filledSlots: 0,
      emptySlots: 3,
      coveragePercent: 0,
    });

    const assistant = report.tiers.find(
      (t) => t.personnelType === 'assistant_technician',
    )!;
    expect(assistant).toMatchObject({
      requiredSlots: 2,
      filledSlots: 1,
      emptySlots: 1,
      coveragePercent: 50,
    });

    // Over-staffed: empty slots clamp at 0 (never a negative "surplus"), while
    // the ratio is the raw filled/required arithmetic, not a fabricated cap.
    const supervisor = report.tiers.find(
      (t) => t.personnelType === 'supervisor',
    )!;
    expect(supervisor).toMatchObject({
      requiredSlots: 1,
      filledSlots: 2,
      emptySlots: 0,
      coveragePercent: 200,
    });

    // Totals come straight from the authoritative coverage result.
    expect(report.totals).toMatchObject({
      requiredSlots: 6,
      filledSlots: 3,
      emptySlots: 3,
      coveragePercent: 50,
    });
  });

  it('never emits a negative count or shortfall anywhere in the report', async () => {
    const report = await buildReport({ coverage: coverageResult(lines) });

    const negative = numericCounts(report).filter(([, value]) => value < 0);
    expect(negative).toEqual([]);
  });

  it('keeps non-canonical tiers visible and attributes unknown roles to technicians', async () => {
    const report = await buildReport({
      coverage: coverageResult([line('radiologist', 2, 1)]),
      personnel: [person({ id: 'p-porter', role: 'porter' })],
    });

    expect(report.tiers.map((t) => t.personnelType)).toEqual([
      'technician',
      'assistant_technician',
      'supervisor',
      'radiologist',
    ]);

    // Unknown operational role is never dropped; it joins the technician tier.
    const tech = report.tiers.find((t) => t.personnelType === 'technician')!;
    expect(tech.personnelCount).toBe(1);

    // Non-canonical coverage tier is reported, not hidden.
    const radiologist = report.tiers.find(
      (t) => t.personnelType === 'radiologist',
    )!;
    expect(radiologist).toMatchObject({
      personnelCount: 0,
      requiredSlots: 2,
      filledSlots: 1,
      emptySlots: 1,
      coveragePercent: 50,
    });

    expect(report.totals).toMatchObject({
      personnelCount: 1,
      requiredSlots: 2,
      filledSlots: 1,
      emptySlots: 1,
      coveragePercent: 50,
    });
  });
});

describe('Faz 6 — capacity report: competency holders are never fabricated', () => {
  const personnel = [
    person({ id: 'p-skill', skills: ['MR_CERTIFIED'] }),
    person({ id: 'p-device-only', deviceSkills: ['CT_CERTIFIED'] }),
    person({ id: 'p-none', role: 'assistant_technician' }),
    person({
      id: 'p-both',
      role: 'supervisor',
      skills: ['MR_CERTIFIED', 'CT_CERTIFIED'],
      deviceSkills: ['MR_CERTIFIED'], // duplicate across fields: still one holder
    }),
  ];

  const devices = [
    { requiredSkills: ['MR_CERTIFIED', 'CT_CERTIFIED'] },
    { requiredSkills: ['CT_CERTIFIED'] },
    { requiredSkills: ['PET_CERTIFIED'] }, // required, but nobody holds it
    { requiredSkills: [] }, // no requirement → no row invented
  ];

  it('counts only real holders and leaves unheld requirements at zero', async () => {
    const report = await buildReport({
      coverage: coverageResult([]),
      personnel,
      devices,
    });

    expect(report.competency.deviceRequirements).toEqual([
      {
        skill: 'CT_CERTIFIED',
        requiredByDeviceCount: 2,
        personnelWithSkillCount: 2, // p-device-only, p-both
      },
      {
        skill: 'MR_CERTIFIED',
        requiredByDeviceCount: 1,
        personnelWithSkillCount: 2, // p-skill, p-both
      },
      {
        skill: 'PET_CERTIFIED',
        requiredByDeviceCount: 1,
        personnelWithSkillCount: 0, // required but unheld → never fabricated
      },
    ]);
  });

  it('marks people without any skill on record as having no competency data', async () => {
    const report = await buildReport({
      coverage: coverageResult([]),
      personnel,
      devices,
    });

    const none = report.personnel.find((p) => p.personnelId === 'p-none')!;
    expect(none.hasCompetencyData).toBe(false);
    expect(none.skills).toEqual([]);
    expect(none.deviceSkills).toEqual([]);

    // A device-only skill still counts as real competency data.
    const deviceOnly = report.personnel.find(
      (p) => p.personnelId === 'p-device-only',
    )!;
    expect(deviceOnly.hasCompetencyData).toBe(true);
    expect(deviceOnly.deviceSkills).toEqual(['CT_CERTIFIED']);

    expect(report.competency.personnelWithCompetencyData).toBe(3);
    expect(report.competency.personnelWithoutCompetencyData).toBe(1);
    expect(
      report.competency.personnelWithCompetencyData +
        report.competency.personnelWithoutCompetencyData,
    ).toBe(report.personnel.length);
  });
});
