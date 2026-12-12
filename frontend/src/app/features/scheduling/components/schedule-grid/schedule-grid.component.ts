import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy, computed, inject, signal, ElementRef } from '@angular/core';
import type { AssignmentDTO, LeaveRequestDTO } from '../../models';
import { ScheduleStore } from '../../store/schedule.store';
import { getDaysInMonth, buildGridRows, SHIFT_TYPE_LABELS, SHIFT_TYPE_COLORS, type GridDay, type GridRow } from '../../utils/grid-utils';
import { leaveTypeLabel } from '../../utils/availability';
import type { QuickAssignCell } from '../../utils/quick-assign';

@Component({
  selector: 'app-schedule-grid',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './schedule-grid.component.html',
  styleUrl: './schedule-grid.component.scss',
})
export class ScheduleGridComponent {
  private readonly store = inject(ScheduleStore);
  private readonly el = inject(ElementRef);

  @Input() selectedAssignmentId: string | null = null;
  @Input() selectedAssignmentIds: string[] = [];
  @Input() isEditable = false;
  @Input() highlightEmpty = false;

  @Output() assignmentClick = new EventEmitter<string>();
  @Output() assignmentToggle = new EventEmitter<string>();
  @Output() cellClick = new EventEmitter<QuickAssignCell>();

  readonly focusedRow = signal(-1);
  readonly focusedCol = signal(-1);

  readonly days = computed(() => {
    const s = this.store.schedule();
    if (!s) return [];
    return getDaysInMonth(s.year, s.month);
  });

  readonly gridRows = computed(() => {
    const assignments = this.store.filteredAssignments();
    return buildGridRows(assignments, new Map(), new Map(), this.store.filteredRoster());
  });

  private readonly conflictIds = computed(() => {
    const set = new Set<string>();
    for (const c of this.store.conflicts()) {
      if (c.context.personnelId) set.add(c.context.personnelId);
    }
    return set;
  });

  onKeyDown(event: KeyboardEvent): void {
    const rows = this.gridRows();
    const cols = this.days();
    if (rows.length === 0 || cols.length === 0) return;

    let row = this.focusedRow();
    let col = this.focusedCol();

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        row = Math.min(row + 1, rows.length - 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        row = Math.max(row - 1, 0);
        break;
      case 'ArrowRight':
        event.preventDefault();
        col = Math.min(col + 1, cols.length - 1);
        break;
      case 'ArrowLeft':
        event.preventDefault();
        col = Math.max(col - 1, 0);
        break;
      case 'Home':
        event.preventDefault();
        col = 0;
        break;
      case 'End':
        event.preventDefault();
        col = cols.length - 1;
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (row >= 0 && col >= 0) {
          this.emitCellClick(rows[row], cols[col].date);
        }
        return;
      default:
        return;
    }

    if (row < 0) row = 0;
    if (col < 0) col = 0;
    this.focusedRow.set(row);
    this.focusedCol.set(col);
  }

  getAssignment(row: GridRow, date: string): AssignmentDTO | undefined {
    for (const [key, a] of row.assignments) {
      if (key.startsWith(date)) return a;
    }
    return undefined;
  }

  hasConflict(assignment: AssignmentDTO): boolean {
    return this.conflictIds().has(assignment.personnelId);
  }

  /** Approved leave covering this exact person/day, if any. Read-only overlay. */
  getLeave(row: GridRow, date: string): LeaveRequestDTO | undefined {
    return this.store.approvedLeaveIndex().get(row.personnelId)?.get(date);
  }

  getLeaveLabel(type: string): string {
    return leaveTypeLabel(type);
  }

  isMultiSelected(assignmentId: string): boolean {
    return this.selectedAssignmentIds.includes(assignmentId);
  }

  getShiftLabel(type: string): string {
    return SHIFT_TYPE_LABELS[type] ?? type;
  }

  getShiftColor(type: string): string {
    return SHIFT_TYPE_COLORS[type] ?? '#94a3b8';
  }

  getAriaLabel(row: GridRow, day: GridDay): string {
    const assignment = this.getAssignment(row, day.date);
    const leave = this.getLeave(row, day.date);
    if (assignment) {
      return `${row.personnelName}, ${day.label} ${day.dayOfMonth}: ${this.getShiftLabel(assignment.shiftType)}${assignment.deviceCode ? ' - ' + assignment.deviceCode : ''}${leave ? ', izin gününde atama' : ''}`;
    }
    if (leave) {
      return `${row.personnelName}, ${day.label} ${day.dayOfMonth}: ${this.getLeaveLabel(leave.type)}`;
    }
    return `${row.personnelName}, ${day.label} ${day.dayOfMonth}: Atanmamış`;
  }

  getAssignmentAriaLabel(assignment: AssignmentDTO): string {
    const parts = [this.getShiftLabel(assignment.shiftType)];
    if (assignment.deviceCode) parts.push(assignment.deviceCode);
    if (assignment.startTime && assignment.endTime) parts.push(`${assignment.startTime}-${assignment.endTime}`);
    return parts.join(', ');
  }

  onAssignmentClick(event: Event, assignmentId: string): void {
    event.stopPropagation();
    const pointer = event as MouseEvent;
    // Ctrl/Cmd/Shift-click toggles the bulk selection instead of selecting one.
    if (pointer.ctrlKey || pointer.metaKey || pointer.shiftKey) {
      event.preventDefault();
      this.assignmentToggle.emit(assignmentId);
      return;
    }
    this.assignmentClick.emit(assignmentId);
  }

  onCellClick(row: GridRow, day: GridDay): void {
    this.emitCellClick(row, day.date);
  }

  private emitCellClick(row: GridRow, date: string): void {
    const assignment = this.getAssignment(row, date);
    if (assignment) {
      this.assignmentClick.emit(assignment.id);
      return;
    }
    this.cellClick.emit({
      date,
      personnelId: row.personnelId,
      personnelName: row.personnelName,
      personnelType: row.personnelType,
      groupId: row.groupId,
    });
  }
}
