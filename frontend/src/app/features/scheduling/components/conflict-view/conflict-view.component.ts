import { Component, inject, ChangeDetectionStrategy, computed } from '@angular/core';
import { ScheduleStore } from '../../store/schedule.store';
import { isHardConflict, CONFLICT_CODE_LABELS, CONFLICT_SEVERITY_LABELS, type ConflictSeverityLevel } from '../../models';

@Component({
  selector: 'app-conflict-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './conflict-view.component.html',
  styleUrl: './conflict-view.component.scss',
})
export class ConflictViewComponent {
  private readonly store = inject(ScheduleStore);

  readonly conflicts = this.store.conflicts;
  readonly hardCount = computed(() => this.store.validationResult()?.hardViolations.total ?? 0);
  readonly softCount = computed(() => this.store.validationResult()?.softViolations.total ?? 0);

  isHard(severity: ConflictSeverityLevel): boolean {
    return isHardConflict(severity);
  }

  getSeverityClass(severity: ConflictSeverityLevel): string {
    return severity.toLowerCase();
  }

  getSeverityLabel(severity: ConflictSeverityLevel): string {
    return CONFLICT_SEVERITY_LABELS[severity] ?? severity;
  }

  getCodeLabel(code: string): string {
    return (CONFLICT_CODE_LABELS as Record<string, string>)[code] ?? code;
  }
}
