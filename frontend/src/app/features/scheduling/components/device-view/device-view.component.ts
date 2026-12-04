import { Component, inject, ChangeDetectionStrategy, computed } from '@angular/core';
import { ScheduleStore } from '../../store/schedule.store';
import { SHIFT_TYPE_LABELS, SHIFT_TYPE_COLORS } from '../../utils/grid-utils';

interface DeviceSummary {
  deviceId: string;
  deviceCode: string;
  totalAssignments: number;
  shifts: Record<string, number>;
  personnel: Set<string>;
}

@Component({
  selector: 'app-device-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './device-view.component.html',
  styleUrl: './device-view.component.scss',
})
export class DeviceViewComponent {
  private readonly store = inject(ScheduleStore);

  readonly deviceSummaries = computed((): DeviceSummary[] => {
    const assignments = this.store.assignments();
    const map = new Map<string, DeviceSummary>();

    for (const a of assignments) {
      if (!a.deviceId) continue;
      if (!map.has(a.deviceId)) {
        map.set(a.deviceId, {
          deviceId: a.deviceId,
          deviceCode: a.deviceCode ?? a.deviceId,
          totalAssignments: 0,
          shifts: {},
          personnel: new Set(),
        });
      }
      const d = map.get(a.deviceId)!;
      d.totalAssignments++;
      d.shifts[a.shiftType] = (d.shifts[a.shiftType] ?? 0) + 1;
      d.personnel.add(a.personnelId);
    }

    return Array.from(map.values()).sort((a, b) => a.deviceCode.localeCompare(b.deviceCode));
  });

  getShiftEntries(d: DeviceSummary): [string, number][] {
    return Object.entries(d.shifts).sort((a, b) => b[1] - a[1]);
  }

  getLabel(type: string): string { return SHIFT_TYPE_LABELS[type] ?? type; }
  getColor(type: string): string { return SHIFT_TYPE_COLORS[type] ?? '#94a3b8'; }
}
