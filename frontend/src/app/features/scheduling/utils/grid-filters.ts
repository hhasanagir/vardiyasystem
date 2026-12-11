import type { AssignmentDTO, RosterMember } from '../models';
import type { NormalizedFilters } from '../models/filter.models';

/**
 * Everything the grid needs to decide whether an assignment or a roster person
 * is visible. `conflictPersonnelIds` is derived from the current conflict list
 * so the conflict filter stays consistent with what the grid paints red.
 */
export interface GridFilterContext extends NormalizedFilters {
  searchTerm: string;
  conflictPersonnelIds: ReadonlySet<string>;
}

function matchesSearch(value: string | null | undefined, term: string): boolean {
  return !!value && value.toLowerCase().includes(term);
}

export function assignmentMatches(assignment: AssignmentDTO, ctx: GridFilterContext): boolean {
  if (ctx.personnelIds.length > 0 && !ctx.personnelIds.includes(assignment.personnelId)) {
    return false;
  }
  if (ctx.deviceIds.length > 0 && (!assignment.deviceId || !ctx.deviceIds.includes(assignment.deviceId))) {
    return false;
  }
  if (ctx.shiftTypes.length > 0 && !ctx.shiftTypes.includes(assignment.shiftType)) {
    return false;
  }
  if (ctx.conflict === 'conflict' && !ctx.conflictPersonnelIds.has(assignment.personnelId)) {
    return false;
  }
  if (ctx.conflict === 'clean' && ctx.conflictPersonnelIds.has(assignment.personnelId)) {
    return false;
  }
  if (ctx.searchTerm) {
    const term = ctx.searchTerm.toLowerCase();
    const hit = matchesSearch(assignment.personnelName, term)
      || matchesSearch(assignment.deviceCode, term)
      || matchesSearch(assignment.shiftType, term);
    if (!hit) return false;
  }
  return true;
}

export function filterAssignments(list: AssignmentDTO[], ctx: GridFilterContext): AssignmentDTO[] {
  return list.filter(a => assignmentMatches(a, ctx));
}

/**
 * Roster rows fill the gaps for people without an assignment. When a filter can
 * only be satisfied by an assignment (device or shift), a person with no visible
 * assignment is hidden; identity, conflict and search filters are applied
 * directly. A "clean" conflict filter keeps unassigned roster rows because they
 * cannot violate anything.
 */
export function filterRoster(
  roster: RosterMember[],
  visibleAssignments: AssignmentDTO[],
  ctx: GridFilterContext,
): RosterMember[] {
  const withVisibleAssignment = new Set(visibleAssignments.map(a => a.personnelId));
  const requiresAssignment = ctx.deviceIds.length > 0 || ctx.shiftTypes.length > 0;

  return roster.filter(person => {
    if (ctx.personnelIds.length > 0 && !ctx.personnelIds.includes(person.id)) return false;
    if (ctx.conflict === 'conflict' && !ctx.conflictPersonnelIds.has(person.id)) return false;
    if (ctx.conflict === 'clean' && ctx.conflictPersonnelIds.has(person.id)) return false;
    if (requiresAssignment && !withVisibleAssignment.has(person.id)) return false;
    if (ctx.searchTerm) {
      const term = ctx.searchTerm.toLowerCase();
      const hit = matchesSearch(person.name, term) || matchesSearch(person.role, term);
      if (!hit) return false;
    }
    return true;
  });
}
