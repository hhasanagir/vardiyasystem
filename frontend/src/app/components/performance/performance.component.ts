import { Component, inject, signal, computed, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { ScheduleService, type AnalyticsOverview } from '../../services/schedule.service';

interface OverviewUnit {
  unit: string;
  name: string;
  rate: number;
  assigned: number;
  total: number;
  night: number;
  day: number;
  evening: number;
}

interface OverviewResponse {
  period: string | { month?: number; year?: number };
  totalPersonnel: number;
  totalShifts: number;
  monthlyOvertime: number;
  nightShiftRatio: number;
  missingShifts: number;
  busiestUnit: string;
  unitOccupancy: { unit: string; name: string; rate: number; assigned: number; total: number }[];
  nightDistribution: { unit: string; name: string; night: number; day: number; evening: number }[];
  daysInMonth: number;
}

interface UnitMetric {
  unit: string;
  name: string;
  coverage: number;
  assigned: number;
  total: number;
  night: number;
  day: number;
  evening: number;
}

@Component({
  selector: 'app-performance',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  templateUrl: './performance.component.html',
  styleUrl: './performance.component.scss',
})
export class PerformanceComponent implements OnInit, OnDestroy {
  private readonly scheduleApi = inject(ScheduleService);
  private readonly destroy$ = new Subject<void>();

  protected readonly overview = signal<OverviewResponse | null>(null);
  protected readonly metrics = signal<UnitMetric[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);

  protected readonly periodLabel = computed(() => {
    const period = this.formatPeriod(this.overview()?.period);
    return period ? `Dönem: ${period}` : 'Metrik yüklenmedi';
  });

  protected readonly avgCoverage = computed(() => {
    const list = this.metrics();
    if (list.length === 0) return 0;
    return Math.round(list.reduce((sum, m) => sum + m.coverage, 0) / list.length);
  });

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private load(): void {
    const now = new Date();
    this.loading.set(true);
    this.loadError.set(null);
    this.scheduleApi.getAnalyticsOverview({ month: now.getMonth() + 1, year: now.getFullYear() }).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (res) => {
        const d = this.toOverview(res);
        this.overview.set(d);
        this.metrics.set(this.buildMetrics(d));
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message || 'Analiz verisi alınamadı.');
        this.overview.set(null);
        this.metrics.set([]);
      }
    });
  }

  private formatPeriod(period: OverviewResponse['period'] | undefined): string {
    if (!period) return '';
    if (typeof period === 'string') return period;
    const { month, year } = period;
    if (!year) return '';
    if (!month || month < 1 || month > 12) return String(year);
    return new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric' })
      .format(new Date(year, month - 1, 1));
  }

  private toOverview(raw: AnalyticsOverview | null): OverviewResponse {
    const occupied = (Array.isArray(raw?.unitOccupancy) ? raw.unitOccupancy : []) as Array<AnalyticsOverview['unitOccupancy'][number] & { name?: string }>;
    const night = (Array.isArray(raw?.nightDistribution) ? raw.nightDistribution : []) as Array<AnalyticsOverview['nightDistribution'][number] & { name?: string }>;
    const u = new Map<string, OverviewUnit>();
    for (const o of occupied) {
      const key = o.unit || o.name || '';
      if (!key) continue;
      u.set(key, {
        unit: key,
        name: o.name || key,
        rate: Number(o.rate) || 0,
        assigned: Number(o.assigned) || 0,
        total: Number(o.total) || 0,
        night: 0,
        day: 0,
        evening: 0,
      });
    }
    for (const n of night) {
      const key = n.unit || n.name || '';
      const entry = u.get(key) || {
        unit: key,
        name: n.name || key,
        rate: 0,
        assigned: 0,
        total: 0,
        night: 0,
        day: 0,
        evening: 0,
      };
      entry.night = Number(n.night) || 0;
      entry.day = Number(n.day) || 0;
      entry.evening = Number(n.evening) || 0;
      u.set(key, entry);
    }
    return {
      period: raw?.period ? `${raw.period.month}/${raw.period.year}` : '',
      totalPersonnel: Number(raw?.totalPersonnel) || 0,
      totalShifts: Number(raw?.totalShifts) || 0,
      monthlyOvertime: Number(raw?.monthlyOvertime) || 0,
      nightShiftRatio: Number(raw?.nightShiftRatio) || 0,
      missingShifts: Number(raw?.missingShifts) || 0,
      busiestUnit: raw?.busiestUnit || '',
      unitOccupancy: occupied.map(o => ({ unit: o.unit, name: o.name || o.unit, rate: Number(o.rate) || 0, assigned: Number(o.assigned) || 0, total: Number(o.total) || 0 })),
      nightDistribution: night.map(n => ({ unit: n.unit, name: n.name || n.unit, night: Number(n.night) || 0, day: Number(n.day) || 0, evening: Number(n.evening) || 0 })),
      daysInMonth: Number(raw?.daysInMonth) || 0,
    };
  }

  private buildMetrics(d: OverviewResponse): UnitMetric[] {
    const u = new Map<string, UnitMetric>();
    for (const o of d.unitOccupancy) {
      const key = o.unit || o.name || '';
      if (!key) continue;
      u.set(key, { unit: key, name: o.name || key, coverage: Number(o.rate) || 0, assigned: Number(o.assigned) || 0, total: Number(o.total) || 0, night: 0, day: 0, evening: 0 });
    }
    for (const n of d.nightDistribution) {
      const key = n.unit || n.name || '';
      if (!key) continue;
      const entry = u.get(key) || { unit: key, name: n.name || key, coverage: 0, assigned: 0, total: 0, night: 0, day: 0, evening: 0 };
      entry.night = Number(n.night) || 0;
      entry.day = Number(n.day) || 0;
      entry.evening = Number(n.evening) || 0;
      u.set(key, entry);
    }
    return [...u.values()];
  }

  protected barHeight(count: number): number {
    const max = Math.max(1, ...this.metrics().flatMap(m => [m.night, m.day, m.evening]));
    if (max <= 0) return 0;
    return Math.round((count / max) * 100);
  }

  protected getUnitColor(unit: string): string {
    const colors: Record<string, string> = { mr: '#3b82f6', bt: '#14b8a6', rontgen: '#f97316', nukleer: '#22c55e', onkoloji: '#ec4899' };
    return colors[unit] || '#6366f1';
  }
}