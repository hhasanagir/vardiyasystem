import { Component, signal, computed, inject, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject, takeUntil } from 'rxjs';
import { ApiService } from '../../services/api.service';
import { NotificationService } from '../../services/notification.service';
import { BadgeComponent } from '../../ui/badge/badge.component';
import { EmptyStateComponent } from '../../ui/empty-state/empty-state.component';

interface RecommendationDto {
  id: string;
  type: string;
  priority: string;
  score: number | null;
  title: string;
  description: string;
  impactFatigue: number | null;
  impactFairness: number | null;
  impactCoverage: number | null;
  impactOverall: number | null;
  shiftIds: string[] | null;
  userIds: string[] | null;
  suggestedActionData: unknown;
  createdAt: string;
}

const REC_SOURCES: Record<string, string> = {
  swap: 'Değişim',
  coverage: 'Kapsama',
  fairness: 'Adalet',
  fatigue: 'Yorgunluk',
  training: 'Eğitim',
  compliance: 'Uyum',
};

interface Recommendation {
  id: string;
  type: 'swap' | 'coverage' | 'fairness' | 'fatigue' | 'training' | 'compliance';
  title: string;
  description: string;
  impact: { label: string; value: string; color: string }[];
  priority: 'high' | 'medium' | 'low';
  source: string;
  createdAt: string;
  actionable: boolean;
}

@Component({
  selector: 'app-smart-recommendations',
  standalone: true,
  imports: [CommonModule, BadgeComponent, EmptyStateComponent],
  templateUrl: './smart-recommendations.component.html',
  styleUrl: './smart-recommendations.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SmartRecommendationsComponent implements OnInit, OnDestroy {
  protected activeFilter = signal<'all' | 'high' | 'medium' | 'low'>('all');

  protected readonly filters = [
    { id: 'all' as const, label: 'Tümü' },
    { id: 'high' as const, label: 'Yüksek Öncelik' },
    { id: 'medium' as const, label: 'Orta' },
    { id: 'low' as const, label: 'Düşük' },
  ];

  private readonly api = inject(ApiService);
  private readonly notification = inject(NotificationService);
  private readonly destroy$ = new Subject<void>();

  protected readonly recommendations = signal<Recommendation[]>([]);
  protected readonly loading = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly busyId = signal<string | null>(null);

  protected readonly highPriority = computed(() => this.recommendations().filter(r => r.priority === 'high').length);
  protected readonly mediumPriority = computed(() => this.recommendations().filter(r => r.priority === 'medium').length);
  protected readonly lowPriority = computed(() => this.recommendations().filter(r => r.priority === 'low').length);

  protected readonly filtered = computed(() => {
    const f = this.activeFilter();
    if (f === 'all') return this.recommendations();
    return this.recommendations().filter(r => r.priority === f);
  });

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
    this.api.get<{ data: RecommendationDto[] }>('/recommendations').pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (res) => {
        const data = res?.data || [];
        this.recommendations.set(data.map(dto => this.mapRecommendation(dto)));
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.loadError.set(err?.message || 'Öneriler yüklenemedi.');
        this.recommendations.set([]);
      }
    });
  }

  protected applyRec(rec: Recommendation): void {
    if (this.busyId()) return;
    this.busyId.set(rec.id);
    this.api.post<unknown>(`/recommendations/${rec.id}/apply`, {}).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: () => {
        this.busyId.set(null);
        this.notification.success('Uygulandı', `"${rec.title}" işleme alındı.`);
        this.load();
      },
      error: (err) => {
        this.busyId.set(null);
        this.notification.error('Uygulama Hatası', err?.message || 'Öneri uygulanamadı.');
      }
    });
  }

  protected dismissRec(rec: Recommendation): void {
    if (this.busyId()) return;
    this.busyId.set(rec.id);
    this.api.post<unknown>(`/recommendations/${rec.id}/dismiss`, {}).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: () => {
        this.busyId.set(null);
        this.notification.success('Kapatıldı', 'Öneri listeden kaldırıldı.');
        this.load();
      },
      error: (err) => {
        this.busyId.set(null);
        this.notification.error('Kapatma Hatası', err?.message || 'Öneri kapatılamadı.');
      }
    });
  }

  private mapRecommendation(dto: RecommendationDto): Recommendation {
    const impact: Recommendation['impact'] = [];
    const addImpact = (label: string, value: number | null, color: string): void => {
      if (typeof value !== 'number' || Number.isNaN(value)) return;
      impact.push({ label, value: `${value > 0 ? '+' : ''}${Math.round(value)}`, color });
    };
    addImpact('Yorgunluk', dto.impactFatigue, '#22c55e');
    addImpact('Adalet', dto.impactFairness, '#3b82f6');
    addImpact('Kapsama', dto.impactCoverage, '#8b5cf6');
    addImpact('Genel', dto.impactOverall, '#6366f1');

    return {
      id: dto.id,
      type: dto.type as Recommendation['type'],
      priority: (dto.priority || 'low').toLowerCase() as 'high' | 'medium' | 'low',
      title: dto.title || 'Öneri',
      description: dto.description || '',
      impact,
      source: REC_SOURCES[dto.type] ? `Sistem · ${REC_SOURCES[dto.type]}` : 'Sistem',
      createdAt: this.formatDate(dto.createdAt),
      actionable: !!dto.suggestedActionData,
    };
  }

  private formatDate(iso: string): string {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
}
