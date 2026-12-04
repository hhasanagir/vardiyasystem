import { Component, inject, OnInit, OnDestroy, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { ScheduleService, ScheduleResponse, ScheduleAlert, VersionHistoryResponse, VersionCompareResult } from '../../services/schedule.service';
import { NotificationService } from '../../services/notification.service';
import { AuthService } from '../../services/auth.service';
import { hasMinRole } from '../../shared/utils/role-hierarchy';

interface ComplianceCheck {
  label: string;
  passed: boolean;
  detail: string;
}
@Component({
  selector: 'app-approval-center',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  templateUrl: './approval-center.component.html',
  styleUrl: './approval-center.component.scss',
})
export class ApprovalCenterComponent implements OnInit, OnDestroy {
  private scheduleApi = inject(ScheduleService);
  private notification = inject(NotificationService);
  private auth = inject(AuthService);
  private destroy$ = new Subject<void>();

  readonly canApprove = computed(() => hasMinRole(this.auth.user()?.role ?? '', 'imaging_director'));
  readonly canPublish = computed(() => hasMinRole(this.auth.user()?.role ?? '', 'imaging_director'));

  activeTab = signal<'versions' | 'diff' | 'assignments'>('versions');
  isLoading = signal(false);
  errorMessage = signal<string | null>(null);
  selectedId = signal<string | null>(null);
  pendingApprovals = signal<ScheduleResponse[]>([]);
  selectedSchedule = signal<ScheduleResponse | null>(null);
  readonly selStatus = computed(() => (this.selectedSchedule()?.status || 'draft') as string);
  versionHistory = signal<VersionHistoryResponse[]>([]);
  diffResult = signal<VersionCompareResult | null>(null);

  diffFromVersion = 0;
  diffToVersion = 0;

  showApproveDialog = signal(false);
  showRejectDialog = signal(false);
  showPublishModal = signal(false);
  approveComment = '';
  rejectReason = '';
  rejectError = signal<string | null>(null);
  isPublishing = signal(false);

  readonly complianceChecks = signal<ComplianceCheck[]>([]);

  ngOnInit() { this.loadPendingApprovals(); }

  ngOnDestroy() { this.destroy$.next(); this.destroy$.complete(); }

  loadPendingApprovals(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.scheduleApi.loadPendingApprovals().pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (schedules) => {
        this.pendingApprovals.set(schedules);
        this.isLoading.set(false);
        if (schedules.length > 0 && !this.selectedId()) this.selectSchedule(schedules[0]);
      },
      error: () => {
        this.isLoading.set(false);
        this.errorMessage.set('Onay bekleyen vardiyalar yüklenemedi');
      }
    });
  }

  selectSchedule(schedule: ScheduleResponse): void {
    if (!schedule.id) return;
    this.selectedId.set(schedule.id);
    this.selectedSchedule.set(schedule);
    this.diffResult.set(null);
    this.activeTab.set('versions');
    this.loadVersionHistory(schedule.id);
    this.loadCompliance(schedule.id);
  }

  loadCompliance(scheduleId: string): void {
    this.scheduleApi.getScheduleAlerts(scheduleId).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (alerts) => {
        const checks: ComplianceCheck[] = [];
        const byType = new Map<string, ScheduleAlert[]>();
        for (const alert of alerts) {
          const list = byType.get(alert.type) || [];
          list.push(alert);
          byType.set(alert.type, list);
        }
        for (const [type, list] of byType) {
          const failed = list.some(a => a.severity === 'warning' || a.severity === 'critical');
          const first = list[0]?.message || '';
          checks.push({
            label: this.complianceLabel(type),
            passed: !failed,
            detail: failed ? first : `${first}${list.length > 1 ? ` (+${list.length - 1})` : ''}`,
          });
        }
        if (checks.length === 0) {
          checks.push({ label: 'Kural Doğrulaması', passed: true, detail: 'İhlal kaydı bulunmuyor.' });
        }
        this.complianceChecks.set(checks);
      },
      error: () => {
        this.complianceChecks.set([{ label: 'Kural Doğrulaması', passed: false, detail: 'Uygunluk verisi alınamadı.' }]);
      }
    });
  }

  private complianceLabel(type: string): string {
    const labels: Record<string, string> = {
      missing_staff: 'Personel Eksikliği',
      understaffed: 'Genel Uygunluk',
      double_booking: 'Çift Atama',
      overtime: 'Fazla Mesai Limiti',
      consecutive_night: 'Ardışık Gece Limiti',
      unassigned_critical: 'Kritik Boş Vardiya',
      workload_imbalance: 'İş Yükü Dengesi',
      shift_threshold: 'Vardiya Eşiği',
    };
    return labels[type] || type;
  }

  loadVersionHistory(scheduleId: string): void {
    this.scheduleApi.loadVersionHistory(scheduleId).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (versions) => {
        this.versionHistory.set(versions);
        if (versions.length >= 2) { this.diffFromVersion = versions[versions.length - 2].version; this.diffToVersion = versions[versions.length - 1].version; }
        else if (versions.length === 1) { this.diffFromVersion = versions[0].version; this.diffToVersion = versions[0].version; }
      },
      error: () => { this.versionHistory.set([]); }
    });
  }

  loadDiff(): void {
    const id = this.selectedId();
    if (!id || !this.diffFromVersion || !this.diffToVersion) return;
    this.scheduleApi.compareVersions(id, this.diffFromVersion, this.diffToVersion).pipe(
      takeUntil(this.destroy$)
    ).subscribe({ next: (r) => this.diffResult.set(r), error: () => this.diffResult.set(null) });
  }

  openApproveDialog(): void { this.approveComment = ''; this.showApproveDialog.set(true); }
  openRejectDialog(): void { this.rejectReason = ''; this.rejectError.set(null); this.showRejectDialog.set(true); }

  approve(): void {
    const id = this.selectedId();
    if (!id) return;
    this.isLoading.set(true);
    this.scheduleApi.approveSchedule(id, this.approveComment || undefined).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.showApproveDialog.set(false);
        this.isLoading.set(false);
        this.notification.success('Onaylandı', 'Plan onaylandı.');
        this.loadPendingApprovals();
      },
      error: (err) => {
        this.isLoading.set(false);
        this.notification.error('Onay Hatası', err?.message || 'Plan onaylanamadı.');
      }
    });
  }

  reject(): void {
    const id = this.selectedId();
    if (!id) return;
    if (!this.rejectReason.trim()) { this.rejectError.set('Reddetme nedeni zorunludur.'); return; }
    this.rejectError.set(null);
    this.isLoading.set(true);
    this.scheduleApi.rejectSchedule(id, this.rejectReason.trim()).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.showRejectDialog.set(false);
        this.isLoading.set(false);
        this.notification.success('Reddedildi', 'Plan reddedildi.');
        this.loadPendingApprovals();
      },
      error: (err) => {
        this.isLoading.set(false);
        this.notification.error('Reddetme Hatası', err?.message || 'Plan reddedilemedi.');
      }
    });
  }

  publish(): void {
    const id = this.selectedId();
    if (!id) return;
    this.isPublishing.set(true);
    this.scheduleApi.publishSchedule(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.showPublishModal.set(false);
        this.isPublishing.set(false);
        this.notification.success('Yayınlandı', 'Plan yayınlandı.');
        this.loadPendingApprovals();
      },
      error: (err) => {
        this.isPublishing.set(false);
        this.notification.error('Yayınlama Hatası', err?.message || 'Plan yayınlanamadı.');
      }
    });
  }

  refresh(): void { this.loadPendingApprovals(); if (this.selectedId()) this.loadVersionHistory(this.selectedId()!); }

  isAtLeast(status: string): boolean {
    const order = ['draft', 'review', 'under_review', 'approved', 'published'];
    const current = this.selectedSchedule()?.status || 'draft';
    return order.indexOf(current) >= order.indexOf(status);
  }

  getUnitLabel(unit: string): string {
    const labels: Record<string, string> = { mr: 'MR', bt: 'BT', rontgen: 'Röntgen', nukleer: 'Nükleer Tıp', onkoloji: 'Radyasyon Onkolojisi' };
    return labels[unit] || unit;
  }

  getUnitColor(unit: string): string {
    const colors: Record<string, string> = { mr: '#3b82f6', bt: '#22c55e', rontgen: '#f59e0b', nukleer: '#a855f7', onkoloji: '#06b6d4' };
    return colors[unit] || '#64748b';
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = { draft: 'Taslak', under_review: 'İncelemede', review: 'İncelemede', approved: 'Onaylandı', published: 'Yayınlandı', archived: 'Arşivlendi', rejected: 'Reddedildi' };
    return labels[status] || status;
  }

  formatDate(d: string | Date): string {
    return new Date(d).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
}
