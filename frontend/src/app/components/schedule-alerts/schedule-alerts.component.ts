import { Component, input, signal, computed, output, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import type { ScheduleAlert } from '../../services/schedule.service';

export interface AlertWarningItem {
  type: string;
  message: string;
  severity: 'warning' | 'error';
  date?: string;
  deviceId?: string;
  shiftType?: string;
  alertKey: string;
}

interface AlertRow {
  key: string;
  severity: 'critical' | 'warning' | 'info';
  message: string;
  deviceId?: string;
  date?: string;
  shiftType?: string;
  alertKey?: string;
  canOpen: boolean;
}

@Component({
  selector: 'app-schedule-alerts',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './schedule-alerts.component.html',
  styleUrl: './schedule-alerts.component.scss',
})
export class ScheduleAlertsComponent {
  alerts = input<ScheduleAlert[]>([]);
  warnings = input<AlertWarningItem[]>([]);
  resolve = output<{ alertKey?: string; deviceId?: string; date?: string; shiftType?: string }>();

  expanded = signal(false);

  criticalCount = computed(() => this.alerts().filter(a => a.severity === 'critical').length);
  warningCount = computed(() => this.alerts().filter(a => a.severity === 'warning').length + this.warnings().length);
  infoCount = computed(() => this.alerts().filter(a => a.severity === 'info').length);
  totalCount = computed(() => this.alerts().length + this.warnings().length);

  combinedItems = computed<AlertRow[]>(() => {
    const items: AlertRow[] = [];
    for (const a of this.alerts()) {
      items.push({
        key: `${a.type}|${a.deviceId || ''}|${a.date || ''}|${a.message}`,
        severity: a.severity === 'critical' ? 'critical' : a.severity === 'warning' ? 'warning' : 'info',
        message: a.message,
        deviceId: a.deviceId,
        date: a.date,
        shiftType: this.extractShiftType(a.message),
        alertKey: `${a.type}|${a.deviceId || ''}|${a.date || ''}|${a.message}`,
        canOpen: !!(a.deviceId && a.date),
      });
    }
    for (const w of this.warnings()) {
      items.push({
        key: `w|${w.alertKey}`,
        severity: w.severity === 'error' ? 'critical' : 'warning',
        message: w.message,
        deviceId: w.deviceId,
        date: w.date,
        shiftType: w.shiftType,
        alertKey: w.alertKey,
        canOpen: !!(w.deviceId && w.date && w.shiftType),
      });
    }
    const order: Record<string, number> = { critical: 0, warning: 1, info: 2 };
    return items.sort((x, y) => (order[x.severity] ?? 3) - (order[y.severity] ?? 3));
  });

  private extractShiftType(message: string): string | undefined {
    const m = message.toLocaleLowerCase('tr-TR');
    if (m.includes('gündüz') || m.includes('gunduz')) return 'day';
    if (m.includes('ikindi') || m.includes('öğle') || m.includes('ogle')) return 'evening';
    if (m.includes('sabah')) return 'morning';
    if (m.includes('gece')) return 'night';
    return undefined;
  }

  onResolveItem(item: AlertRow): void {
    if (item.canOpen) {
      this.resolve.emit({ deviceId: item.deviceId, date: item.date, shiftType: item.shiftType });
    } else if (item.alertKey) {
      this.resolve.emit({ alertKey: item.alertKey });
    }
  }
}
