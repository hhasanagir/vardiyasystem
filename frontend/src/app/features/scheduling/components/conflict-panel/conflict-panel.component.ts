import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { ScheduleStore } from '../../store/schedule.store';
import { CONFLICT_CODE_LABELS, CONFLICT_SEVERITY_COLORS, type ConflictDTO } from '../../models';

@Component({
  selector: 'app-conflict-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './conflict-panel.component.html',
  styleUrl: './conflict-panel.component.scss',
})
export class ConflictPanelComponent {
  private readonly store = inject(ScheduleStore);

  get conflicts(): ConflictDTO[] { return this.store.conflicts(); }
  get criticalCount(): number { return this.conflicts.filter(c => c.severity === 'CRITICAL').length; }
  get errorCount(): number { return this.conflicts.filter(c => c.severity === 'ERROR').length; }
  get warningCount(): number { return this.conflicts.filter(c => c.severity === 'WARNING').length; }

  getCodeLabel(code: string): string {
    return CONFLICT_CODE_LABELS[code as keyof typeof CONFLICT_CODE_LABELS] ?? code;
  }

  getSeverityColor(severity: string): string {
    return CONFLICT_SEVERITY_COLORS[severity as keyof typeof CONFLICT_SEVERITY_COLORS] ?? '#94a3b8';
  }
}
