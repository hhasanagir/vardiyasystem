/**
 * PHASE — Faz 2: read-only capacity / coverage reporting for the planning
 * dashboard (single source of truth).
 *
 * This service does NOT re-implement or change coverage semantics. It calls the
 * SAME authoritative `CoverageEngine` via `ScheduleCoverageService` and layers
 * reporting on top:
 *   - per-tier (technician / assistant / supervisor) required / filled / empty
 *   - nominal tier capacity (hours), assigned hours & shifts, utilisation
 *   - per-person monthly shifts / hours
 *   - device competency requirements vs how many personnel actually hold them
 *
 * No data is written and no personnel/competency records are invented: personnel
 * with an empty skill set are reported as `hasCompetencyData: false`, never
 * assumed certified.
 */

import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma.service';
import { ScheduleCoverageService } from './schedule-coverage.service';
import { CoverageResult } from '../domain/coverage/coverage-types';

export type CapacityTier = 'technician' | 'assistant_technician' | 'supervisor';

export interface CapacityTierReport {
  personnelType: string;
  personnelCount: number;
  /** Slots the plan requires for this tier (authoritative coverage engine). */
  requiredSlots: number;
  /** Slots filled by a matching, available assignment. */
  filledSlots: number;
  /** requiredSlots - filledSlots. */
  emptySlots: number;
  /** filledSlots / requiredSlots (100 when nothing is required). */
  coveragePercent: number;
  /** Nominal monthly hours = Σ maxWeeklyHours × calendar weeks touched. */
  capacityHours: number;
  /** Hours from working assignments attributed to this tier. */
  assignedHours: number;
  /** Count of working assignments attributed to this tier. */
  assignedShifts: number;
  /** assignedHours / capacityHours (null when capacity is 0/unknown). */
  utilizationPercent: number | null;
}

export interface CapacityPersonReport {
  personnelId: string;
  name: string;
  role: string;
  personnelType: string;
  maxWeeklyHours: number;
  assignedShifts: number;
  assignedHours: number;
  /** True only when the person has at least one skill/device skill on record. */
  hasCompetencyData: boolean;
  /** Raw `skills` on record (authoritative coverage field). Never inferred. */
  skills: string[];
  /** Raw `deviceSkills` on record (authoritative coverage field). Never inferred. */
  deviceSkills: string[];
  /** Optimistic-lock version, so the competency editor can update safely. */
  version: number;
}

export interface CapacityCompetencyReport {
  /** A skill/device id that at least one active device requires. */
  skill: string;
  /** Number of active devices in the unit that require this skill. */
  requiredByDeviceCount: number;
  /** Active personnel whose `skills` or `deviceSkills` include this skill. */
  personnelWithSkillCount: number;
}

export interface ScheduleCapacityReport {
  scheduleId: string;
  unitId: string;
  year: number;
  month: number;
  status: string;
  generatedAt: string;
  totals: {
    personnelCount: number;
    requiredSlots: number;
    filledSlots: number;
    emptySlots: number;
    coveragePercent: number;
    capacityHours: number;
    assignedHours: number;
    assignedShifts: number;
  };
  tiers: CapacityTierReport[];
  personnel: CapacityPersonReport[];
  competency: {
    deviceRequirements: CapacityCompetencyReport[];
    personnelWithCompetencyData: number;
    personnelWithoutCompetencyData: number;
  };
}

const TIER_ORDER: CapacityTier[] = [
  'technician',
  'assistant_technician',
  'supervisor',
];
const WORKING_SHIFT_TYPES = new Set(['day', 'evening', 'night', 'morning']);

interface CapacityPersonnelRow {
  id: string;
  name: string;
  role: string;
  skills: string[];
  deviceSkills: string[];
  maxWeeklyHours: number;
  version: number;
}

interface CapacityAssignmentRow {
  personnelId: string;
  shiftType: string;
  startTime: string;
  endTime: string;
}

@Injectable()
export class ScheduleCapacityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly coverageService: ScheduleCoverageService,
  ) {}

  async getCapacityReport(scheduleId: string): Promise<ScheduleCapacityReport> {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id: scheduleId },
      select: { id: true, unitId: true, year: true, month: true, status: true },
    });
    if (!schedule) {
      throw new NotFoundException(`Schedule ${scheduleId} not found`);
    }

    const unitId = schedule.unitId;
    const year = schedule.year;
    const month = schedule.month;

    const [coverage, personnelRows, assignmentRows, deviceRows] =
      await Promise.all([
        this.coverageService.evaluateScheduleCoverage({
          unitId,
          scheduleId,
          year,
          month,
        }),
        this.prisma.personnel.findMany({
          where: { unitId, isActive: true },
          select: {
            id: true,
            name: true,
            role: true,
            skills: true,
            deviceSkills: true,
            maxWeeklyHours: true,
            version: true,
          },
        }),
        this.prisma.assignment.findMany({
          where: { scheduleId },
          select: {
            personnelId: true,
            shiftType: true,
            startTime: true,
            endTime: true,
          },
        }),
        this.prisma.device.findMany({
          where: { unitId, isActive: true },
          select: { requiredSkills: true },
        }),
      ]);

    const personnel = personnelRows as CapacityPersonnelRow[];
    const assignments = assignmentRows as CapacityAssignmentRow[];
    const weeks = weeksTouched(year, month);

    const personTier = new Map<string, CapacityTier>();
    for (const p of personnel) personTier.set(p.id, normalizeTier(p.role));

    // Per-person working pairs: shifts + hours.
    const personShifts = new Map<string, number>();
    const personHours = new Map<string, number>();
    for (const a of assignments) {
      if (!WORKING_SHIFT_TYPES.has(normalizeShiftType(a.shiftType))) continue;
      const hours = assignmentHours(a.startTime, a.endTime);
      personShifts.set(
        a.personnelId,
        (personShifts.get(a.personnelId) ?? 0) + 1,
      );
      personHours.set(
        a.personnelId,
        (personHours.get(a.personnelId) ?? 0) + hours,
      );
    }

    const personnelReports: CapacityPersonReport[] = personnel
      .map((p) => ({
        personnelId: p.id,
        name: p.name,
        role: p.role,
        personnelType: personTier.get(p.id)!,
        maxWeeklyHours: p.maxWeeklyHours,
        assignedShifts: personShifts.get(p.id) ?? 0,
        assignedHours: round1(personHours.get(p.id) ?? 0),
        hasCompetencyData:
          (p.skills?.length ?? 0) + (p.deviceSkills?.length ?? 0) > 0,
        skills: p.skills ?? [],
        deviceSkills: p.deviceSkills ?? [],
        version: p.version,
      }))
      .sort(
        (a, b) =>
          a.personnelType.localeCompare(b.personnelType) ||
          a.name.localeCompare(b.name, 'tr'),
      );

    const tiers = this.buildTiers(
      coverage,
      personnel,
      personTier,
      personShifts,
      personHours,
      weeks,
    );

    const totals = {
      personnelCount: personnel.length,
      requiredSlots: coverage.requiredSlots,
      filledSlots: coverage.assignedSlots,
      emptySlots: Math.max(coverage.requiredSlots - coverage.assignedSlots, 0),
      coveragePercent: coverage.coveragePercent,
      capacityHours: round1(tiers.reduce((sum, t) => sum + t.capacityHours, 0)),
      assignedHours: round1(tiers.reduce((sum, t) => sum + t.assignedHours, 0)),
      assignedShifts: tiers.reduce((sum, t) => sum + t.assignedShifts, 0),
    };

    const competency = buildCompetency(personnel, deviceRows);

    return {
      scheduleId: schedule.id,
      unitId,
      year,
      month,
      status: schedule.status,
      generatedAt: new Date().toISOString(),
      totals,
      tiers,
      personnel: personnelReports,
      competency,
    };
  }

  private buildTiers(
    coverage: CoverageResult,
    personnel: CapacityPersonnelRow[],
    personTier: Map<string, CapacityTier>,
    personShifts: Map<string, number>,
    personHours: Map<string, number>,
    weeks: number,
  ): CapacityTierReport[] {
    // Coverage line aggregates per tier (authoritative engine output).
    const requiredByTier = new Map<string, number>();
    const filledByTier = new Map<string, number>();
    for (const line of coverage.lines) {
      requiredByTier.set(
        line.personnelType,
        (requiredByTier.get(line.personnelType) ?? 0) + line.required,
      );
      filledByTier.set(
        line.personnelType,
        (filledByTier.get(line.personnelType) ?? 0) + line.assigned,
      );
    }

    // Stable tier list: canonical tiers first, then any extra tiers that appear
    // in coverage (defensive — keeps the shape stable but never hides data).
    const extraTiers = [...requiredByTier.keys()].filter(
      (t) => !TIER_ORDER.includes(t as CapacityTier),
    );
    const tierKeys = [...TIER_ORDER, ...extraTiers.sort()];

    return tierKeys.map((tier) => {
      const members = personnel.filter((p) => personTier.get(p.id) === tier);
      const personnelCount = members.length;

      let capacityHours = 0;
      let assignedHours = 0;
      let assignedShifts = 0;
      for (const p of members) {
        if (p.maxWeeklyHours > 0) capacityHours += p.maxWeeklyHours * weeks;
        assignedHours += personHours.get(p.id) ?? 0;
        assignedShifts += personShifts.get(p.id) ?? 0;
      }

      const requiredSlots = requiredByTier.get(tier) ?? 0;
      const filledSlots = filledByTier.get(tier) ?? 0;
      const emptySlots = Math.max(requiredSlots - filledSlots, 0);

      return {
        personnelType: tier,
        personnelCount,
        requiredSlots,
        filledSlots,
        emptySlots,
        coveragePercent:
          requiredSlots === 0
            ? 100
            : Math.round((filledSlots / requiredSlots) * 100),
        capacityHours: round1(capacityHours),
        assignedHours: round1(assignedHours),
        assignedShifts,
        utilizationPercent:
          capacityHours > 0
            ? Math.round((assignedHours / capacityHours) * 100)
            : null,
      };
    });
  }
}

function buildCompetency(
  personnel: CapacityPersonnelRow[],
  deviceRows: { requiredSkills: string[] }[],
): ScheduleCapacityReport['competency'] {
  const requiredCounts = new Map<string, number>();
  for (const d of deviceRows) {
    for (const skill of d.requiredSkills ?? []) {
      if (!skill) continue;
      requiredCounts.set(skill, (requiredCounts.get(skill) ?? 0) + 1);
    }
  }

  const deviceRequirements: CapacityCompetencyReport[] = [
    ...requiredCounts.entries(),
  ]
    .map(([skill, requiredByDeviceCount]) => ({
      skill,
      requiredByDeviceCount,
      personnelWithSkillCount: personnel.filter(
        (p) =>
          (p.skills ?? []).includes(skill) ||
          (p.deviceSkills ?? []).includes(skill),
      ).length,
    }))
    .sort((a, b) => a.skill.localeCompare(b.skill));

  const withData = personnel.filter(
    (p) => (p.skills?.length ?? 0) + (p.deviceSkills?.length ?? 0) > 0,
  ).length;

  return {
    deviceRequirements,
    personnelWithCompetencyData: withData,
    personnelWithoutCompetencyData: personnel.length - withData,
  };
}

export function normalizeTier(role?: string): CapacityTier {
  const r = (role ?? '').trim().toLowerCase();
  if (
    !r ||
    r === 'technician' ||
    r === 'senior_technician' ||
    r.startsWith('technician_')
  ) {
    return 'technician';
  }
  if (
    r === 'assistant' ||
    r === 'assistant_technician' ||
    r === 'assistant-technician' ||
    r === 'yardımcı'
  ) {
    return 'assistant_technician';
  }
  if (r === 'supervisor') return 'supervisor';
  // Unknown operational role: attribute to technician rather than drop the person.
  return 'technician';
}

function normalizeShiftType(value?: string): string {
  return (value ?? '').trim().toLowerCase();
}

/** Duration in hours; an end time <= start time is treated as crossing midnight. */
export function assignmentHours(startTime?: string, endTime?: string): number {
  const s = toMinutes(startTime);
  const e = toMinutes(endTime);
  if (s === null || e === null) return 0;
  const duration = e > s ? e - s : e + 1440 - s;
  return duration / 60;
}

function toMinutes(value?: string): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

/** Distinct Monday-based week keys overlapping the calendar month. */
export function weeksTouched(year: number, month: number): number {
  const days = new Date(year, month, 0).getDate();
  const keys = new Set<string>();
  for (let day = 1; day <= days; day++) {
    const d = new Date(Date.UTC(year, month - 1, day));
    const weekday = d.getUTCDay();
    const fromMonday = weekday === 0 ? 6 : weekday - 1;
    d.setUTCDate(d.getUTCDate() - fromMonday);
    keys.add(d.toISOString().slice(0, 10));
  }
  return keys.size;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}
