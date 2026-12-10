/**
 * Faz 2 — read-only capacity / coverage report returned by
 * `GET /schedules-ddd/:id/capacity`.
 *
 * Single source of truth: the backend's authoritative CoverageEngine produces
 * the required/filled/empty slot numbers; this layer adds tier, per-person and
 * competency detail. Nothing here is client-computed or fabricated.
 */

export interface CapacityTierReport {
  personnelType: 'technician' | 'assistant_technician' | 'supervisor' | string;
  personnelCount: number;
  requiredSlots: number;
  filledSlots: number;
  emptySlots: number;
  coveragePercent: number;
  capacityHours: number;
  assignedHours: number;
  assignedShifts: number;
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
  hasCompetencyData: boolean;
  /** Raw `skills` on record (authoritative coverage field). Never inferred. */
  skills: string[];
  /** Raw `deviceSkills` on record (authoritative coverage field). Never inferred. */
  deviceSkills: string[];
  /** Optimistic-lock version for the competency editor. */
  version: number;
}

export interface CapacityCompetencyReport {
  skill: string;
  requiredByDeviceCount: number;
  personnelWithSkillCount: number;
}

export interface ScheduleCapacityTotals {
  personnelCount: number;
  requiredSlots: number;
  filledSlots: number;
  emptySlots: number;
  coveragePercent: number;
  capacityHours: number;
  assignedHours: number;
  assignedShifts: number;
}

export interface ScheduleCapacityReport {
  scheduleId: string;
  unitId: string;
  year: number;
  month: number;
  status: string;
  generatedAt: string;
  totals: ScheduleCapacityTotals;
  tiers: CapacityTierReport[];
  personnel: CapacityPersonReport[];
  competency: {
    deviceRequirements: CapacityCompetencyReport[];
    personnelWithCompetencyData: number;
    personnelWithoutCompetencyData: number;
  };
}
