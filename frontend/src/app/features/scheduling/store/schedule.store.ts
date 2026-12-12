import { Injectable, signal, computed } from '@angular/core';
import type { Schedule, ValidationResult, FairnessResult, ConflictDTO, ScheduleError, ScheduleCapacityReport, RosterMember, LeaveRequestDTO } from '../models';
import {
  EMPTY_SCHEDULE_FILTERS,
  hasFilterSelection,
  normalizeScheduleFilters,
  type ScheduleFilters,
} from '../models/filter.models';
import { filterAssignments, filterRoster } from '../utils/grid-filters';
import { buildLeaveDateIndex, countLeaveDays, type LeaveDateIndex } from '../utils/availability';

export type ScheduleTab = 'grid' | 'conflicts' | 'validation' | 'fairness' | 'coverage' | 'capacity' | 'versions' | 'approval';

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';

export interface VersionConflictState {
  active: boolean;
  localVersion: number;
  serverVersion: number;
  scheduleId: string;
}

interface ScheduleState {
  schedule: Schedule | null;
  validationResult: ValidationResult | null;
  fairnessResult: FairnessResult | null;
  capacity: ScheduleCapacityReport | null;
  capacityLoading: boolean;
  capacityError: string | null;
  conflicts: ConflictDTO[];
  roster: RosterMember[];
  leaveRequests: LeaveRequestDTO[];
  loading: boolean;
  error: string | null;
  activeError: ScheduleError | null;
  activeTab: ScheduleTab;
  selectedAssignmentId: string | null;
  selectedAssignmentIds: string[];
  selectedCellDate: string | null;
  filters: ScheduleFilters;
  searchTerm: string;
  dirty: boolean;
  generating: boolean;
  generatingProgress: number;
  publishing: boolean;
  connectionState: ConnectionState;
  versionConflict: VersionConflictState;
}

@Injectable({ providedIn: 'root' })
export class ScheduleStore {
  private readonly state = signal<ScheduleState>({
    schedule: null,
    validationResult: null,
    fairnessResult: null,
    capacity: null,
    capacityLoading: false,
    capacityError: null,
    conflicts: [],
    roster: [],
    leaveRequests: [],
    loading: false,
    error: null,
    activeError: null,
    activeTab: 'grid',
    selectedAssignmentId: null,
    selectedAssignmentIds: [],
    selectedCellDate: null,
    filters: EMPTY_SCHEDULE_FILTERS,
    searchTerm: '',
    dirty: false,
    generating: false,
    generatingProgress: 0,
    publishing: false,
    connectionState: 'connecting',
    versionConflict: { active: false, localVersion: 0, serverVersion: 0, scheduleId: '' },
  });

  readonly schedule = computed(() => this.state().schedule);
  readonly validationResult = computed(() => this.state().validationResult);
  readonly fairnessResult = computed(() => this.state().fairnessResult);
  readonly capacity = computed(() => this.state().capacity);
  readonly capacityLoading = computed(() => this.state().capacityLoading);
  readonly capacityError = computed(() => this.state().capacityError);
  readonly conflicts = computed(() => this.state().conflicts);
  readonly roster = computed(() => this.state().roster);
  readonly leaveRequests = computed(() => this.state().leaveRequests);

  /**
   * Read-only leave overlay for the visible period. Approved rows are expanded
   * per person/day so the grid can paint a leave marker without any writes.
   */
  readonly approvedLeaveIndex = computed<LeaveDateIndex>(() => {
    const schedule = this.state().schedule;
    if (!schedule) return new Map();
    return buildLeaveDateIndex(this.state().leaveRequests, {
      unitId: schedule.unitId,
      year: schedule.year,
      month: schedule.month,
    });
  });
  readonly leaveDayCount = computed(() => countLeaveDays(this.approvedLeaveIndex()));
  readonly loading = computed(() => this.state().loading);
  readonly error = computed(() => this.state().error);
  readonly activeError = computed(() => this.state().activeError);
  readonly activeTab = computed(() => this.state().activeTab);
  readonly selectedAssignmentId = computed(() => this.state().selectedAssignmentId);
  readonly selectedAssignmentIds = computed(() => this.state().selectedAssignmentIds);
  readonly selectedAssignmentCount = computed(() => this.state().selectedAssignmentIds.length);
  readonly selectedCellDate = computed(() => this.state().selectedCellDate);
  readonly filters = computed(() => this.state().filters);
  readonly searchTerm = computed(() => this.state().searchTerm);
  readonly dirty = computed(() => this.state().dirty);
  readonly generating = computed(() => this.state().generating);
  readonly generatingProgress = computed(() => this.state().generatingProgress);
  readonly publishing = computed(() => this.state().publishing);
  readonly connectionState = computed(() => this.state().connectionState);
  readonly versionConflict = computed(() => this.state().versionConflict);

  readonly scheduleId = computed(() => this.state().schedule?.id ?? null);
  readonly status = computed(() => this.state().schedule?.status ?? null);
  readonly version = computed(() => this.state().schedule?.version ?? 0);
  readonly assignments = computed(() => this.state().schedule?.assignments ?? []);
  readonly isEditable = computed(() => {
    const s = this.state().schedule?.status;
    return s === 'draft' || s === 'rejected' || s === 'generated' || s === 'validated';
  });
  readonly isPublished = computed(() => {
    const s = this.state().schedule?.status;
    return s === 'published' || s === 'archived';
  });
  readonly approvalData = computed(() => this.state().schedule?.approvalData ?? null);

  readonly assignmentCount = computed(() => this.assignments().length);

  readonly hardViolationCount = computed(() => {
    return this.state().validationResult?.hardViolations.total ?? 0;
  });
  readonly softViolationCount = computed(() => {
    return this.state().validationResult?.softViolations.total ?? 0;
  });
  readonly fairnessScore = computed(() => {
    return this.state().validationResult?.fairness.overallScore ?? this.state().fairnessResult?.overallScore ?? 0;
  });
  readonly overallScore = computed(() => {
    return this.state().validationResult?.score.overall ?? 0;
  });

  readonly scheduleScore = computed(() => {
    const v = this.state().validationResult;
    if (!v) return null;
    return {
      overall: v.score.overall,
      fairness: v.fairness.overallScore,
      hardViolations: v.hardViolations.total,
      softViolations: v.softViolations.total,
    };
  });

  readonly hasActiveFilters = computed(() =>
    hasFilterSelection(this.state().filters) || this.state().searchTerm.trim().length > 0,
  );

  private readonly conflictPersonnelIds = computed(() => {
    const set = new Set<string>();
    for (const c of this.state().conflicts) {
      if (c.context.personnelId) set.add(c.context.personnelId);
    }
    return set;
  });

  private readonly filterContext = computed(() => ({
    ...normalizeScheduleFilters(this.state().filters),
    searchTerm: this.state().searchTerm.trim(),
    conflictPersonnelIds: this.conflictPersonnelIds(),
  }));

  readonly filteredAssignments = computed(() =>
    filterAssignments(this.assignments(), this.filterContext()),
  );

  /**
   * Roster rows follow the same filters as the assignments so an empty person
   * row cannot bypass an active search or a device/shift/conflict filter.
   */
  readonly filteredRoster = computed(() =>
    filterRoster(this.roster(), this.filteredAssignments(), this.filterContext()),
  );

  readonly uniquePersonnel = computed(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const a of this.assignments()) {
      if (!map.has(a.personnelId)) {
        map.set(a.personnelId, { id: a.personnelId, name: a.personnelName ?? a.personnelId });
      }
    }
    // Active roster people without an assignment must be filterable too.
    for (const p of this.roster()) {
      if (!map.has(p.id)) map.set(p.id, { id: p.id, name: p.name });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  });

  readonly uniqueDevices = computed(() => {
    const map = new Map<string, { id: string; code: string }>();
    for (const a of this.assignments()) {
      if (a.deviceId && !map.has(a.deviceId)) {
        map.set(a.deviceId, { id: a.deviceId, code: a.deviceCode ?? a.deviceId });
      }
    }
    return Array.from(map.values());
  });

  readonly hasVersionConflict = computed(() => this.state().versionConflict.active);
  readonly isBusy = computed(() => this.state().generating || this.state().publishing || this.state().loading);

  loadSchedule(schedule: Schedule): void {
    this.state.update(s => {
      // Drop ids that no longer exist (e.g. after a bulk remove) so the bulk
      // bar never shows a stale count. A partial payload (some callers/tests)
      // keeps the current selection instead of wiping it.
      let selectedAssignmentIds = s.selectedAssignmentIds;
      if (Array.isArray(schedule.assignments)) {
        const existing = new Set(schedule.assignments.map(a => a.id));
        selectedAssignmentIds = s.selectedAssignmentIds.filter(id => existing.has(id));
      }
      return {
        ...s,
        schedule,
        selectedAssignmentIds,
        loading: false,
        error: null,
        activeError: null,
        conflicts: [],
        validationResult: null,
        dirty: false,
      };
    });
  }

  loadSchedules(schedules: Schedule[]): void {
    if (schedules.length > 0) {
      this.loadSchedule(schedules[0]);
    }
  }

  setRoster(roster: RosterMember[]): void {
    this.state.update(s => ({ ...s, roster }));
  }

  setLeaveRequests(leaveRequests: LeaveRequestDTO[]): void {
    this.state.update(s => ({ ...s, leaveRequests }));
  }

  setValidation(result: ValidationResult): void {
    this.state.update(s => ({
      ...s,
      validationResult: result,
      conflicts: result.hardViolations.conflicts.concat(result.softViolations.warnings),
    }));
  }

  setFairness(result: FairnessResult): void {
    this.state.update(s => ({ ...s, fairnessResult: result }));
  }

  setCapacity(report: ScheduleCapacityReport | null): void {
    this.state.update(s => ({
      ...s,
      capacity: report,
      capacityLoading: false,
      capacityError: report ? null : s.capacityError,
    }));
  }

  setCapacityLoading(loading: boolean): void {
    this.state.update(s => ({
      ...s,
      capacityLoading: loading,
      capacityError: loading ? null : s.capacityError,
    }));
  }

  setCapacityError(error: string | null): void {
    this.state.update(s => ({ ...s, capacityError: error, capacityLoading: false }));
  }

  clearCapacity(): void {
    this.state.update(s => ({ ...s, capacity: null, capacityLoading: false, capacityError: null }));
  }

  setLoading(loading: boolean): void {
    this.state.update(s => ({ ...s, loading }));
  }

  setError(error: string | null): void {
    this.state.update(s => ({ ...s, error, activeError: null, loading: false }));
  }

  setActiveError(err: ScheduleError | null): void {
    this.state.update(s => ({
      ...s,
      activeError: err,
      error: err ? err.userMessage : null,
      loading: false,
    }));
  }

  setActiveTab(tab: ScheduleTab): void {
    this.state.update(s => ({ ...s, activeTab: tab }));
  }

  selectAssignment(assignmentId: string | null): void {
    this.state.update(s => ({ ...s, selectedAssignmentId: assignmentId, selectedAssignmentIds: [] }));
  }

  selectCell(date: string | null): void {
    this.state.update(s => ({ ...s, selectedCellDate: date }));
  }

  /** Adds/removes one assignment from the bulk-edit selection. */
  toggleAssignmentSelection(assignmentId: string): void {
    this.state.update(s => {
      const exists = s.selectedAssignmentIds.includes(assignmentId);
      return {
        ...s,
        selectedAssignmentId: null,
        selectedAssignmentIds: exists
          ? s.selectedAssignmentIds.filter(id => id !== assignmentId)
          : [...s.selectedAssignmentIds, assignmentId],
      };
    });
  }

  setAssignmentSelection(assignmentIds: readonly string[]): void {
    this.state.update(s => ({
      ...s,
      selectedAssignmentId: null,
      selectedAssignmentIds: Array.from(new Set(assignmentIds)),
    }));
  }

  clearAssignmentSelection(): void {
    this.state.update(s => ({ ...s, selectedAssignmentIds: [] }));
  }

  setFilters(filters: ScheduleFilters): void {
    this.state.update(s => ({ ...s, filters }));
  }

  clearFilters(): void {
    this.state.update(s => ({ ...s, filters: EMPTY_SCHEDULE_FILTERS }));
  }

  setSearchTerm(term: string): void {
    this.state.update(s => ({ ...s, searchTerm: term }));
  }

  clearSelection(): void {
    this.state.update(s => ({
      ...s,
      selectedAssignmentId: null,
      selectedAssignmentIds: [],
      selectedCellDate: null,
    }));
  }

  setDirty(dirty: boolean): void {
    this.state.update(s => ({ ...s, dirty }));
  }

  setGenerating(generating: boolean, progress = 0): void {
    this.state.update(s => ({ ...s, generating, generatingProgress: progress }));
  }

  setGeneratingProgress(progress: number): void {
    this.state.update(s => ({ ...s, generatingProgress: progress }));
  }

  setPublishing(publishing: boolean): void {
    this.state.update(s => ({ ...s, publishing }));
  }

  setConnectionState(conn: ConnectionState): void {
    this.state.update(s => ({ ...s, connectionState: conn }));
  }

  triggerVersionConflict(localVersion: number, serverVersion: number, scheduleId: string): void {
    this.state.update(s => ({
      ...s,
      versionConflict: { active: true, localVersion, serverVersion, scheduleId },
    }));
  }

  resolveVersionConflict(): void {
    this.state.update(s => ({
      ...s,
      versionConflict: { active: false, localVersion: 0, serverVersion: 0, scheduleId: '' },
    }));
  }

  clearAll(): void {
    this.state.set({
      schedule: null,
      validationResult: null,
      fairnessResult: null,
      conflicts: [],
      roster: [],
      leaveRequests: [],
      loading: false,
      error: null,
      activeError: null,
      activeTab: 'grid',
      selectedAssignmentId: null,
      selectedAssignmentIds: [],
      selectedCellDate: null,
      filters: EMPTY_SCHEDULE_FILTERS,
      searchTerm: '',
      dirty: false,
      generating: false,
      generatingProgress: 0,
      publishing: false,
      connectionState: 'connecting',
      versionConflict: { active: false, localVersion: 0, serverVersion: 0, scheduleId: '' },
      capacity: null,
      capacityLoading: false,
      capacityError: null,
    });
  }
}
