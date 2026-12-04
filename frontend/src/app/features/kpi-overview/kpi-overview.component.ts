import { Component, signal, computed, inject, ChangeDetectionStrategy, OnDestroy, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { SkeletonComponent } from '../../ui/skeleton/skeleton.component';
import { CardComponent } from '../../ui/card/card.component';
import { BadgeComponent } from '../../ui/badge/badge.component';
import { ApiService } from '../../services/api.service';
import type { AnalyticsOverview } from '../../services/schedule.service';


interface KpiMetric {
  id: string;
  label: string;
  value: number;
  target: number;
  unit: string;
  format: 'number' | 'percent' | 'hours' | 'ratio';
  trend: number;
  category: 'coverage' | 'efficiency' | 'quality' | 'compliance';
}

interface KpiCategory {
  id: string;
  label: string;
  icon: string;
  color: string;
  metrics: KpiMetric[];
}

@Component({
  selector: 'app-kpi-overview',
  standalone: true,
  imports: [CommonModule, FormsModule, SkeletonComponent, CardComponent, BadgeComponent],
  templateUrl: './kpi-overview.component.html',
  styleUrl: './kpi-overview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiOverviewComponent implements OnDestroy {
  private router = inject(Router);
  private api = inject(ApiService);
  private destroy$ = new Subject<void>();

  protected selectedPeriod = signal<string>('this-month');
  protected loading = signal(false);
  protected error = signal<string | null>(null);

  protected readonly overallScore = computed(() => {
    const cats = this.categories();
    const metrics = cats.flatMap(c => c.metrics);
    if (metrics.length === 0) return 0;
    const pcts = metrics.map(m => Math.min(100, Math.round((m.value / m.target) * 100)));
    return Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length);
  });

  protected readonly overallTrend = computed(() => {
    const cats = this.categories();
    const metrics = cats.flatMap(c => c.metrics);
    if (metrics.length === 0) return 0;
    return Math.round(metrics.reduce((a, m) => a + m.trend, 0) / metrics.length);
  });

  protected readonly categories = signal<KpiCategory[]>([]);

  constructor() {
    effect(() => {
      this.selectedPeriod();
      queueMicrotask(() => this.loadKpis());
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  refresh(): void {
    this.loadKpis();
  }

  private loadKpis(): void {
    this.loading.set(true);
    this.error.set(null);
    const now = new Date();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    this.api.get<AnalyticsOverview>(`/analytics/overview?month=${month}&year=${year}`).pipe(
      takeUntil(this.destroy$),
    ).subscribe({
      next: (res) => {
        const totalShifts = res?.totalShifts || 0;
        const missingShifts = res?.missingShifts || 0;
        const nightRatio = res?.nightShiftRatio || 0;
        const totalPersonnel = res?.totalPersonnel || 0;
        const totalSlots = totalShifts + missingShifts;
        const coveragePercent = totalSlots > 0 ? Math.round((totalShifts / totalSlots) * 100) : 0;
        const occupancy = (res?.unitOccupancy || []) as Array<{ rate: number }>;
        const avgOccupancy = occupancy.length
          ? Math.round(occupancy.reduce((s, u) => s + (u.rate || 0), 0) / occupancy.length)
          : 0;
        const overtimeHours = res?.monthlyOvertime || 0;

        this.categories.set([
          {
            id: 'coverage', label: 'Kapsama', icon: '', color: '#3b82f6',
            metrics: [
              { id: 'shift-fill', label: 'Vardiya Doluluk', value: coveragePercent, target: 95, unit: '%', format: 'percent', trend: 0, category: 'coverage' },
              { id: 'unit-occupancy', label: 'Ort. Ünite Doluluk', value: avgOccupancy, target: 85, unit: '%', format: 'percent', trend: 0, category: 'coverage' },
              { id: 'missing-shifts', label: 'Boş Vardiya', value: missingShifts, target: 0, unit: '', format: 'number', trend: 0, category: 'coverage' },
            ]
          },
          {
            id: 'efficiency', label: 'Verimlilik', icon: '', color: '#14b8a6',
            metrics: [
              { id: 'overtime', label: 'Fazla Mesai (saat)', value: overtimeHours, target: 100, unit: 'sa', format: 'hours', trend: 0, category: 'efficiency' },
              { id: 'avg-hours', label: 'Ort. Saat/Personel', value: totalPersonnel > 0 ? Math.round((totalShifts * 8) / totalPersonnel) : 0, target: 160, unit: 'sa', format: 'hours', trend: 0, category: 'efficiency' },
            ]
          },
          {
            id: 'quality', label: 'Kalite', icon: '', color: '#8b5cf6',
            metrics: [
              { id: 'night-ratio', label: 'Gece Vardiya Oranı', value: nightRatio, target: 33, unit: '%', format: 'percent', trend: 0, category: 'quality' },
            ]
          },
          {
            id: 'compliance', label: 'Uyumluluk', icon: '', color: '#f97316',
            metrics: [
              { id: 'total-personnel', label: 'Aktif Personel', value: totalPersonnel, target: totalPersonnel || 1, unit: '', format: 'number', trend: 0, category: 'compliance' },
            ]
          },
        ]);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'KPI verileri yüklenemedi');
        this.loading.set(false);
      },
    });
  }

  formatValue(m: KpiMetric): string {
    if (m.format === 'percent') return `%${m.value}`;
    if (m.format === 'hours') return `${m.value}sa`;
    return String(m.value);
  }

  formatTarget(m: KpiMetric): string {
    if (m.format === 'percent') return `%${m.target}`;
    if (m.format === 'hours') return `${m.target}sa`;
    return String(m.target);
  }

  getMetricPercent(m: KpiMetric): number {
    return Math.min(100, Math.round((m.value / m.target) * 100));
  }

  getMetricSeverity(m: KpiMetric): 'success' | 'warning' | 'danger' {
    const pct = this.getMetricPercent(m);
    if (pct >= 90) return 'success';
    if (pct >= 70) return 'warning';
    return 'danger';
  }

  getMetricStatus(m: KpiMetric): string {
    const pct = this.getMetricPercent(m);
    if (pct >= 90) return 'Hedefe Yakın';
    if (pct >= 70) return 'İyileştirilebilir';
    return 'Kritik';
  }

  getMetricBarColor(m: KpiMetric): string {
    const pct = this.getMetricPercent(m);
    if (pct >= 90) return 'var(--status-success)';
    if (pct >= 70) return 'var(--status-warning)';
    return 'var(--status-danger)';
  }
}
