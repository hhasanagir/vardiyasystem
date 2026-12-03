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
  template: `
    <div class="fairness-page">
      <header class="page-header">
        <div class="header-left">
          <h1>Adalet Analizi</h1>
          <p class="subtitle">Vardiya dağılımı eşitliği ve personnel performansı</p>
        </div>
        <div class="header-right">
          <select class="unit-filter" [(ngModel)]="selectedUnit">
            <option value="all">Tüm Birimler</option>
            <option value="mr">MR</option>
            <option value="bt">BT</option>
            <option value="rontgen">Röntgen</option>
            <option value="nukleer">Nükleer Tıp</option>
            <option value="onkoloji">Radyasyon Onkolojisi</option>
          </select>
        </div>
      </header>

      @if (loading()) {
        <div class="fairness-note">Gerçek vardiya yükü verileri yükleniyor...</div>
      }
      @if (loadError()) {
        <div class="fairness-note error">{{ loadError() }}</div>
      }

      <div class="fairness-overview">
        <div class="overview-card main">
          <div class="overview-header">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M12 20V10M18 20V4M6 20v-4"/>
            </svg>
            Genel Adalet Skoru
          </div>
          <div class="score-display" [class]="getScoreClass(overallScore())">
            {{ overallScore() }}%
          </div>
          <div class="score-label">{{ getScoreLabel(overallScore()) }}</div>
        </div>
        <div class="overview-card">
          <div class="overview-header">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>
            </svg>
            Personel Sayısı
          </div>
          <div class="stat-value">{{ personnel().length }}</div>
          <div class="stat-label">Aktif Personel</div>
        </div>
        <div class="overview-card">
          <div class="overview-header">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/>
              <line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
            </svg>
            Gece Vardiyası
          </div>
          <div class="stat-value">{{ avgNightShifts() }}</div>
          <div class="stat-label">Ortalama/Personel</div>
        </div>
        <div class="overview-card">
          <div class="overview-header">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/>
              <line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
              <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/>
              <line x1="21" y1="12" x2="23" y2="12"/>
            </svg>
            Hafta Sonu
          </div>
          <div class="stat-value">{{ avgWeekendShifts() }}</div>
          <div class="stat-label">Ortalama/Personel</div>
        </div>
      </div>

      <div class="distribution-chart">
        <h3>Vardiya Dağılımı</h3>
        <div class="chart-container">
          <div class="distribution-bars">
            @for (item of distributionData(); track item.name) {
              <div class="dist-item" [class.negative]="item.deviation < -10" [class.positive]="item.deviation > 10">
                <div class="personnel-name">{{ item.name }}</div>
                <div class="bar-container">
                  <div class="bar-center"></div>
                  <div class="bar-track">
                    <div class="bar-fill" [style.width.%]="Math.abs(item.value)" [class.negative]="item.value < 0"></div>
                  </div>
                </div>
                <div class="deviation" [class]="getDeviationClass(item.deviation)">
                  {{ item.deviation > 0 ? '+' : '' }}{{ item.deviation }}%
                </div>
              </div>
            }
          </div>
          <div class="chart-legend">
            <span class="legend-item"><span class="dot"></span> Referans: 50%</span>
          </div>
        </div>
      </div>

      <div class="personnel-table scroll-container scroll-sticky-head">
        <table>
          <thead>
            <tr>
              <th>Personel</th>
              <th>Birim</th>
              <th>Gece</th>
              <th>Hafta Sonu</th>
              <th>Toplam Saat</th>
              <th>Yorgunluk</th>
              <th>Adalet Skoru</th>
              <th>Sapma</th>
            </tr>
          </thead>
          <tbody>
            @for (person of filteredPersonnel(); track person.id) {
              <tr>
                <td>
                  <div class="personnel-cell">
                    <span class="avatar" [style.background]="getAvatarColor(person.fairnessScore)">{{ person.name.charAt(0) }}</span>
                    <span>{{ person.name }}</span>
                  </div>
                </td>
                <td><span class="unit-badge" [class]="person.unit">{{ getUnitLabel(person.unit) }}</span></td>
                <td>{{ person.nightShifts }}</td>
                <td>{{ person.weekendShifts ?? '—' }}</td>
                <td>{{ person.totalHours }}s</td>
                <td>
                  <div class="fatigue-cell">
                    @if (person.avgFatigue !== null) {
                      <div class="fatigue-bar">
                        <div class="fatigue-fill" [style.width.%]="person.avgFatigue" [class.high]="person.avgFatigue > 70"></div>
                      </div>
                      <span>{{ person.avgFatigue }}%</span>
                    } @else {
                      <span>—</span>
                    }
                  </div>
                </td>
                <td>
                  <span class="score-badge" [class]="getScoreClass(person.fairnessScore)">{{ person.fairnessScore }}%</span>
                </td>
                <td>
                  <span class="deviation-badge" [class]="getDeviationClass(person.deviation)">
                    {{ person.deviation > 0 ? '+' : '' }}{{ person.deviation }}%
                  </span>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
  styles: [`
    .fairness-page {
      height: 100%;
      display: flex;
      flex-direction: column;
      gap: 1.5rem;
    }

    .page-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    }

    .page-header h1 {
      font-size: 1.5rem;
      font-weight: 600;
      color: #f8fafc;
      margin: 0;
    }

    .subtitle {
      font-size: 0.875rem;
      color: #64748b;
      margin: 0.25rem 0 0;
    }

    .fairness-note {
      padding: 8px 12px;
      border-radius: 8px;
      background: rgba(30, 41, 59, 0.6);
      border: 1px solid rgba(71, 85, 105, 0.2);
      color: #94a3b8;
      font-size: 0.875rem;
    }
    .fairness-note.error { border-color: rgba(239, 68, 68, 0.4); color: #fca5a5; }

    .unit-filter {
      padding: 10px 16px;
      background: rgba(30, 41, 59, 0.6);
      border: 1px solid rgba(71, 85, 105, 0.2);
      border-radius: 8px;
      color: #e2e8f0;
      font-size: 0.875rem;
    }

    .fairness-overview {
      display: grid;
      grid-template-columns: 2fr repeat(3, 1fr);
      gap: 1rem;
    }

    .overview-card {
      padding: 1.5rem;
      background: rgba(30, 41, 59, 0.6);
      border: 1px solid rgba(71, 85, 105, 0.2);
      border-radius: 12px;
    }

    .overview-card.main {
      border-top: 3px solid #8b5cf6;
    }

    .overview-header {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.875rem;
      font-weight: 500;
      color: #94a3b8;
      margin-bottom: 1rem;
    }

    .overview-header svg {
      color: #8b5cf6;
    }

    .score-display {
      font-size: 3rem;
      font-weight: 700;
      color: #f8fafc;
    }

    .score-display.good { color: #34d399; }
    .score-display.warning { color: #fbbf24; }
    .score-display.critical { color: #f87171; }

    .score-label {
      font-size: 0.875rem;
      color: #64748b;
      margin-top: 0.25rem;
    }

    .stat-value {
      font-size: 2rem;
      font-weight: 700;
      color: #f8fafc;
    }

    .stat-label {
      font-size: 0.75rem;
      color: #64748b;
      margin-top: 0.25rem;
    }

    .distribution-chart {
      background: rgba(30, 41, 59, 0.6);
      border: 1px solid rgba(71, 85, 105, 0.2);
      border-radius: 12px;
      padding: 1.5rem;
    }

    .distribution-chart h3 {
      font-size: 1rem;
      font-weight: 600;
      color: #e2e8f0;
      margin: 0 0 1.5rem;
    }

    .chart-container {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .distribution-bars {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      max-height: 300px;
      overflow-y: auto;
    }

    .dist-item {
      display: grid;
      grid-template-columns: 120px 1fr 60px;
      align-items: center;
      gap: 1rem;
    }

    .personnel-name {
      font-size: 0.8125rem;
      color: #e2e8f0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bar-container {
      position: relative;
      display: flex;
      align-items: center;
    }

    .bar-center {
      position: absolute;
      left: 50%;
      width: 1px;
      height: 100%;
      background: rgba(255, 255, 255, 0.2);
    }

    .bar-track {
      width: 100%;
      height: 8px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 4px;
    }

    .bar-fill {
      height: 100%;
      background: #8b5cf6;
      border-radius: 4px;
    }

    .bar-fill.negative {
      background: #f87171;
      margin-left: auto;
    }

    .deviation {
      font-size: 0.75rem;
      font-weight: 600;
      text-align: right;
    }

    .deviation.good { color: #34d399; }
    .deviation.warning { color: #fbbf24; }
    .deviation.critical { color: #f87171; }

    .chart-legend {
      display: flex;
      justify-content: center;
    }

    .legend-item {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.75rem;
      color: #64748b;
    }

    .dot {
      width: 8px;
      height: 8px;
      background: rgba(255, 255, 255, 0.3);
      border-radius: 50%;
    }

    .personnel-table {
      flex: 1;
      min-height: 0;
      background: rgba(30, 41, 59, 0.4);
      border: 1px solid rgba(71, 85, 105, 0.2);
      border-radius: 12px;
    }

    table {
      width: 100%;
      border-collapse: collapse;
    }

    th, td {
      padding: 12px 16px;
      text-align: left;
      border-bottom: 1px solid rgba(255, 255, 255, 0.05);
    }

    th {
      background: rgba(15, 23, 42, 0.5);
      font-size: 0.75rem;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
    }

    td {
      font-size: 0.875rem;
      color: #e2e8f0;
    }

    .personnel-cell {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .avatar {
      width: 32px;
      height: 32px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 8px;
      color: white;
      font-size: 0.75rem;
      font-weight: 600;
    }

    .unit-badge {
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 0.6875rem;
      font-weight: 500;
    }

    .unit-badge.mr { background: rgba(59, 130, 246, 0.15); color: #60a5fa; }
    .unit-badge.bt { background: rgba(20, 184, 166, 0.15); color: #2dd4bf; }
    .unit-badge.rontgen { background: rgba(249, 115, 22, 0.15); color: #fb923c; }
    .unit-badge.nukleer { background: rgba(34, 197, 94, 0.15); color: #4ade80; }
    .unit-badge.onkoloji { background: rgba(236, 72, 153, 0.15); color: #f472b6; }

    .fatigue-cell {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .fatigue-bar {
      width: 60px;
      height: 6px;
      background: rgba(255, 255, 255, 0.1);
      border-radius: 3px;
    }

    .fatigue-fill {
      height: 100%;
      background: #10b981;
      border-radius: 3px;
    }

    .fatigue-fill.high {
      background: #f59e0b;
    }

    .score-badge, .deviation-badge {
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 0.75rem;
      font-weight: 600;
    }

    .score-badge.good, .deviation-badge.good { background: rgba(52, 211, 153, 0.15); color: #34d399; }
    .score-badge.warning, .deviation-badge.warning { background: rgba(251, 191, 36, 0.15); color: #fbbf24; }
    .score-badge.critical, .deviation-badge.critical { background: rgba(248, 113, 113, 0.15); color: #f87171; }
  `]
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
