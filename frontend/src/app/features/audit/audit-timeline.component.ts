import { Component, inject, OnInit, OnDestroy, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { ScheduleService } from '../../services/schedule.service';
import type { AuditLogEntry, AuditTimelineSummary as TimelineSummary } from '../../domain/models/audit-log';

interface SuspiciousActivity {
  id: string;
  type: 'multiple_failed_logins' | 'off_hours_access' | 'bulk_operation' | 'unauthorized_attempt' | 'data_export';
  label: string;
  description: string;
  risk: 'high' | 'medium' | 'low';
  time: string;
  user: string;
  count: number;
}

@Component({
  selector: 'app-audit-timeline',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  templateUrl: './audit-timeline.component.html',
  styleUrl: './audit-timeline.component.scss',
})
export class AuditTimelineComponent implements OnInit, OnDestroy {
  private scheduleApi = inject(ScheduleService);
  private destroy$ = new Subject<void>();
  readonly Object = Object;

  filters = { startDate: '', endDate: '', action: '', limit: 100 };
  entries = signal<AuditLogEntry[]>([]);
  summary = signal<TimelineSummary | null>(null);
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);

readonly suspiciousActivities = signal<SuspiciousActivity[]>([]);

  ngOnInit() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    this.filters.endDate = now.toISOString().split('T')[0];
    this.filters.startDate = thirtyDaysAgo.toISOString().split('T')[0];
    this.loadTimeline();
  }

  ngOnDestroy() { this.destroy$.next(); this.destroy$.complete(); }

  loadTimeline(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.scheduleApi.loadAuditTimeline({
      startDate: this.filters.startDate || undefined,
      endDate: this.filters.endDate || undefined,
      limit: this.filters.limit,
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (response) => { this.entries.set(response.entries); this.summary.set(response.summary); this.isLoading.set(false); },
      error: () => { this.errorMessage.set('Denetim kayıtları yüklenirken bir hata oluştu.'); this.isLoading.set(false); }
    });
  }

  applyFilters(): void { this.loadTimeline(); }
  refresh(): void { this.loadTimeline(); }

  toggleFlag(entry: AuditLogEntry): void {
    entry.isFlagged = !entry.isFlagged;
    this.entries.update(entries => [...entries]);
  }

  getRiskIcon(risk: string): string {
    return risk === 'high' ? '!' : risk === 'medium' ? '?' : '·';
  }

  formatDate(timestamp: Date | string): string {
    return new Date(timestamp).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
}
