import { Component, inject, signal, computed, ChangeDetectionStrategy, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, takeUntil } from 'rxjs/operators';
import { ApiService } from '../../services/api.service';
import { ScheduleService, type AnalyticsWorkloadRow } from '../../services/schedule.service';

interface PersonnelFairness {
  id: string;
  name: string;
  unit: string;
  nightShifts: number;
  weekendShifts: number | null;
  totalHours: number;
  avgFatigue: number | null;
  fairnessScore: number;
  deviation: number;
}

interface PersonnelRow {
  id: string;
  name?: string;
  unitId?: string;
}

interface UnitRow {
  id: string;
  code?: string;
  name?: string;
}

@Component({
  selector: 'app-fairness-analysis',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  templateUrl: './fairness-analysis.component.html',
  styleUrl: './fairness-analysis.component.scss',
})
export class FairnessAnalysisComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private scheduleApi = inject(ScheduleService);
  private destroy$ = new Subject<void>();

  selectedUnit = 'all';
  Math = Math;

  readonly loading = signal(false);
  readonly loadError = signal<string | null>(null);
  readonly personnel = signal<PersonnelFairness[]>([]);

  ngOnInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private load(): void {
    this.loading.set(true);
    this.loadError.set(null);

    forkJoin({
      workload: this.scheduleApi.getAnalyticsWorkload().pipe(catchError(() => of([] as AnalyticsWorkloadRow[]))),
      personnel: this.api.get<PersonnelRow[]>('/personnel').pipe(catchError(() => of([] as PersonnelRow[]))),
      units: this.api.get<UnitRow[]>('/units').pipe(catchError(() => of([] as UnitRow[]))),
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: ({ workload, personnel, units }) => {
        this.personnel.set(this.mapPersonnel(workload, personnel, units));
        this.loading.set(false);
        if (!Array.isArray(workload) || workload.length === 0) {
          this.loadError.set('Analitik servisinden personel vardiya yükü verisi alınamadı.');
        }
      },
      error: () => {
        this.loading.set(false);
        this.loadError.set('Adalet analizi verileri yüklenemedi.');
        this.personnel.set([]);
      },
    });
  }

  private mapPersonnel(workload: AnalyticsWorkloadRow[], personnel: PersonnelRow[], units: UnitRow[]): PersonnelFairness[] {
    const rows = Array.isArray(workload) ? workload : [];
    const personnelById = new Map<string, PersonnelRow>(
      (Array.isArray(personnel) ? personnel : []).map(p => [p.id, p]),
    );
    const unitLabels = new Map<string, string>(
      (Array.isArray(units) ? units : []).map(u => [u.id, u.code || u.name || u.id]),
    );
    const avgShifts = rows.length
      ? rows.reduce((sum, r) => sum + (Number(r?.totalShifts) || 0), 0) / rows.length
      : 0;

    return rows.map(r => {
      const person = personnelById.get(r?.personnelId);
      const totalShifts = Number(r?.totalShifts) || 0;
      const deviation = avgShifts > 0 ? Math.round(((totalShifts - avgShifts) / avgShifts) * 100) : 0;
      const unit = person
        ? (unitLabels.get(person.unitId ?? '') || person.unitId || '')
        : (r?.role || '');
      return {
        id: r?.personnelId || '',
        name: r?.personnelName || person?.name || r?.personnelId || '',
        unit,
        nightShifts: Number(r?.nightShifts) || 0,
        // Backend workload has no weekend-shift or fatigue fields. Showing a
        // fabricated number here would be misleading, so leave them unknown.
        weekendShifts: null,
        avgFatigue: null,
        totalHours: Number(r?.totalHours) || 0,
        fairnessScore: Math.max(0, Math.min(100, 100 - Math.abs(deviation))),
        deviation,
      };
    });
  }

  filteredPersonnel = computed(() => {
    const unit = this.selectedUnit;
    if (unit === 'all') return this.personnel();
    return this.personnel().filter(p => p.unit === unit);
  });

  overallScore = computed(() => {
    const list = this.personnel();
    return list.length
      ? Math.round(list.reduce((sum, p) => sum + p.fairnessScore, 0) / list.length)
      : 0;
  });
  avgNightShifts = computed(() => {
    const list = this.personnel();
    return list.length
      ? Math.round(list.reduce((sum, p) => sum + p.nightShifts, 0) / list.length)
      : 0;
  });
  avgWeekendShifts = computed(() => '—');

  distributionData = computed(() => {
    return this.personnel()
      .map(p => ({
        name: p.name,
        value: p.deviation,
        deviation: p.deviation
      }))
      .sort((a, b) => b.deviation - a.deviation);
  });

  getScoreClass(score: number): string {
    if (score >= 85) return 'good';
    if (score >= 70) return 'warning';
    return 'critical';
  }

  getScoreLabel(score: number): string {
    if (score >= 85) return 'Mükemmel - Dağılım dengeli';
    if (score >= 70) return 'İyi - Küçük düzeltmeler gerekebilir';
    return 'Düzeltme gerekli - Adaletsiz dağılım';
  }

  getDeviationClass(dev: number): string {
    if (Math.abs(dev) <= 10) return 'good';
    if (Math.abs(dev) <= 20) return 'warning';
    return 'critical';
  }

  getUnitLabel(unit: string): string {
    const labels: Record<string, string> = { mr: 'MR', bt: 'BT', rontgen: 'RÖ', nukleer: 'NT', onkoloji: 'RÖO' };
    return labels[unit] || unit;
  }

  getAvatarColor(score: number): string {
    if (score >= 85) return 'linear-gradient(135deg, #10b981, #059669)';
    if (score >= 70) return 'linear-gradient(135deg, #f59e0b, #d97706)';
    return 'linear-gradient(135deg, #ef4444, #dc2626)';
  }
}
