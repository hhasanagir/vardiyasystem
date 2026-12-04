import { Component, inject, ChangeDetectionStrategy, computed } from '@angular/core';
import { ScheduleStore } from '../../store/schedule.store';
import { SHIFT_TYPE_LABELS, SHIFT_TYPE_COLORS } from '../../utils/grid-utils';

interface PersonnelDay {
  date: string;
  shiftType: string;
  deviceCode: string | null;
  startTime: string;
  endTime: string;
}

interface PersonnelSummary {
  personnelId: string;
  personnelName: string;
  totalDays: number;
  shifts: Record<string, number>;
  days: PersonnelDay[];
}

@Component({
  selector: 'app-personnel-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './personnel-view.component.html',
  styleUrl: './personnel-view.component.scss',
})
export class PersonnelViewComponent {
  private readonly store = inject(ScheduleStore);

  readonly personnelSummaries = computed((): PersonnelSummary[] => {
    const assignments = this.store.assignments();
    const map = new Map<string, PersonnelSummary>();

    for (const a of assignments) {
      if (!map.has(a.personnelId)) {
        map.set(a.personnelId, {
          personnelId: a.personnelId,
          personnelName: a.personnelName ?? a.personnelId,
          totalDays: 0,
          shifts: {},
          days: [],
        });
      }
      const s = map.get(a.personnelId)!;
      s.totalDays++;
      s.shifts[a.shiftType] = (s.shifts[a.shiftType] ?? 0) + 1;
      s.days.push({ date: a.date, shiftType: a.shiftType, deviceCode: a.deviceCode ?? null, startTime: a.startTime, endTime: a.endTime });
    }

    return Array.from(map.values()).sort((a, b) => a.personnelName.localeCompare(b.personnelName, 'tr'));
  });

  getShiftEntries(p: PersonnelSummary): [string, number][] {
    return Object.entries(p.shifts).sort((a, b) => b[1] - a[1]);
  }

  getLabel(type: string): string {
    return SHIFT_TYPE_LABELS[type] ?? type;
  }

  getColor(type: string): string {
    return SHIFT_TYPE_COLORS[type] ?? '#94a3b8';
  }
}
