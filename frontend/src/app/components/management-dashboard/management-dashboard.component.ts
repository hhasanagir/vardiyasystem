import { Component, inject, OnInit, OnDestroy, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import {
  ScheduleService,
  type AnalyticsDeviceUtilizationRow,
  type AnalyticsOvertimeRow,
  type AnalyticsOverview,
  type AnalyticsWorkloadRow,
} from '../../services/schedule.service';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-management-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './management-dashboard.component.html',
  styleUrl: './management-dashboard.component.scss',
})
export class ManagementDashboardComponent implements OnInit, OnDestroy {
  private scheduleService = inject(ScheduleService);
  private authService = inject(AuthService);
  private destroy$ = new Subject<void>();

  protected months = [
    { value: 1, label: 'Ocak' }, { value: 2, label: 'Şubat' }, { value: 3, label: 'Mart' },
    { value: 4, label: 'Nisan' }, { value: 5, label: 'Mayıs' }, { value: 6, label: 'Haziran' },
    { value: 7, label: 'Temmuz' }, { value: 8, label: 'Ağustos' }, { value: 9, label: 'Eylül' },
    { value: 10, label: 'Ekim' }, { value: 11, label: 'Kasım' }, { value: 12, label: 'Aralık' },
  ];

  protected years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i);
  protected units = [
    { value: 'mr', label: 'MR' },
    { value: 'bt', label: 'BT' },
    { value: 'rontgen', label: 'Röntgen' },
    { value: 'nukleer', label: 'Nükleer Tıp' },
    { value: 'onkoloji', label: 'RONK' },
  ];

  protected selectedMonth = new Date().getMonth() + 1;
  protected selectedYear = new Date().getFullYear();
  protected selectedUnit = '';

  protected loading = signal(false);
  protected error = signal<string | null>(null);
  protected overview = signal<AnalyticsOverview | null>(null);
  protected workloadData = signal<AnalyticsWorkloadRow[]>([]);
  protected overtimeData = signal<AnalyticsOvertimeRow[]>([]);
  protected deviceUtilData = signal<AnalyticsDeviceUtilizationRow[]>([]);

  ngOnInit() {
    this.loadAll();
  }

  ngOnDestroy() {
    this.destroy$.next();
    this.destroy$.complete();
  }

  protected loadAll() {
    this.loading.set(true);
    this.error.set(null);

    const params: { month?: number; year?: number; unitType?: string } = {
      month: this.selectedMonth,
      year: this.selectedYear,
    };
    if (this.selectedUnit) params.unitType = this.selectedUnit;

    Promise.all([
      this.fetchOverview(params),
      this.fetchWorkload(params),
      this.fetchOvertime(params),
      this.fetchDeviceUtil(params),
    ]).catch(() => {}).finally(() => this.loading.set(false));
  }

  private fetchOverview(params: { month?: number; year?: number; unitType?: string }): Promise<void> {
    return new Promise(resolve => {
      this.scheduleService.getAnalyticsOverview(params)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (data) => { this.overview.set(data); resolve(); },
          error: (err) => { this.error.set(err.message || 'Veri yüklenemedi'); resolve(); },
        });
    });
  }

  private fetchWorkload(params: { month?: number; year?: number; unitType?: string }): Promise<void> {
    return new Promise(resolve => {
      this.scheduleService.getAnalyticsWorkload(params)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (data) => { this.workloadData.set(data); resolve(); },
          error: () => resolve(),
        });
    });
  }

  private fetchOvertime(params: { month?: number; year?: number; unitType?: string }): Promise<void> {
    return new Promise(resolve => {
      this.scheduleService.getAnalyticsOvertime(params)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (data) => { this.overtimeData.set(data); resolve(); },
          error: () => resolve(),
        });
    });
  }

  private fetchDeviceUtil(params: { month?: number; year?: number; unitType?: string }): Promise<void> {
    return new Promise(resolve => {
      this.scheduleService.getAnalyticsDeviceUtilization(params)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (data) => { this.deviceUtilData.set(data); resolve(); },
          error: () => resolve(),
        });
    });
  }

  // ---- Pie chart computation ----

  protected pieSlices = computed(() => {
    const dist = this.overview()?.nightDistribution || [];
    const total = dist.reduce((s, d) => s + d.night, 0);
    if (total === 0) return [];

    const colors = ['#3b82f6', '#f59e0b', '#ef4444', '#22c55e', '#a78bfa', '#06b6d4', '#ec4899'];
    let currentAngle = 0;
    const cx = 100, cy = 100, r = 85;

    return dist.map((d, i) => {
      const sliceAngle = (d.night / total) * 360;
      const startAngle = currentAngle;
      const endAngle = currentAngle + sliceAngle;
      currentAngle = endAngle;

      const startRad = (startAngle - 90) * Math.PI / 180;
      const endRad = (endAngle - 90) * Math.PI / 180;

      const x1 = cx + r * Math.cos(startRad);
      const y1 = cy + r * Math.sin(startRad);
      const x2 = cx + r * Math.cos(endRad);
      const y2 = cy + r * Math.sin(endRad);

      const largeArc = sliceAngle > 180 ? 1 : 0;
      const path = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;

      return { ...d, path, color: colors[i % colors.length], night: d.night };
    });
  });

  protected hasNightData = computed(() => {
    const dist = this.overview()?.nightDistribution || [];
    return dist.some(d => d.night > 0);
  });

  // ---- Color helpers ----

  protected getBarColor(rate: number): string {
    if (rate >= 90) return '#22c55e';
    if (rate >= 70) return '#3b82f6';
    if (rate >= 50) return '#f59e0b';
    return '#ef4444';
  }

  protected getUtilColor(rate: number): string {
    if (rate >= 80) return '#22c55e';
    if (rate >= 50) return '#3b82f6';
    if (rate >= 30) return '#f59e0b';
    return '#6b7280';
  }

  protected getOvertimeColor(pct: number): string {
    if (pct >= 50) return '#ef4444';
    if (pct >= 25) return '#f59e0b';
    return '#3b82f6';
  }

  protected getOvertimePct(hours: number, max: number): number {
    if (max === 0) return 0;
    return Math.min(100, (hours / max) * 100);
  }

  protected maxOvertime = computed(() => {
    const data = this.overtimeData();
    if (!data?.length) return 0;
    return Math.max(...data.map(d => d.overtimeHours));
  });
}
