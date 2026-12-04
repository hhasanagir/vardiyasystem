import { Component, computed, inject, ChangeDetectionStrategy, OnInit, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth.service';
import { DashboardService } from '../../services/dashboard.service';
import { CardComponent } from '../../ui/card/card.component';
import { SkeletonComponent } from '../../ui/skeleton/skeleton.component';
import { BadgeComponent } from '../../ui/badge/badge.component';
import { EmptyStateComponent } from '../../ui/empty-state/empty-state.component';
import { fadeAnimation } from '../../core/animations/route-transitions';
import { SafeHtmlPipe } from '../../shared/pipes/safe-html.pipe';

interface DashboardKpi {
  id: string;
  label: string;
  value: number | string;
  unit: string;
  change: number;
  trend: 'up' | 'down' | 'neutral';
  icon: string;
  color: string;
  route?: string;
  hint?: string;
}

interface DashboardAlert {
  id: string;
  type: 'warning' | 'danger' | 'info' | 'success';
  title: string;
  description: string;
  time: string;
  action?: { label: string; route: string };
}

interface DashboardUnit {
  id: string;
  label: string;
  color: string;
  icon: string;
  activeDevices: number;
  staffCount: number;
  occupancy: number;
  missingAssignments: number;
  route: string;
}

const SHIFT_TYPE_LABELS: Record<string, string> = {
  day: 'Gündüz Vardiyası',
  evening: 'Akşam Vardiyası',
  night: 'Gece Vardiyası',
  morning: 'Sabah Vardiyası',
  off: 'İzin',
  leave: 'Yıllık İzin',
  sick: 'Rapor',
  training: 'Eğitim',
  backup: 'Yedek',
};

const AUTO_REFRESH_MS = 60000;

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, CardComponent, SkeletonComponent, BadgeComponent, EmptyStateComponent, SafeHtmlPipe],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
  animations: [fadeAnimation],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardComponent implements OnInit, OnDestroy {
  private auth = inject(AuthService);
  private router = inject(Router);
  private dashboardService = inject(DashboardService);
  private autoRefresh?: ReturnType<typeof setInterval>;

  readonly user = computed(() => this.auth.user());
  readonly today = computed(() => new Date().toLocaleDateString('tr-TR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }));
  readonly greeting = computed(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Günaydın';
    if (h < 18) return 'İyi günler';
    return 'İyi akşamlar';
  });

  readonly dashboardData = computed(() => this.dashboardService.dashboard());
  readonly isLoading = computed(() => this.dashboardService.isLoading());
  readonly errorMessage = computed(() => this.dashboardService.error());
  readonly lastUpdated = computed(() => {
    const iso = this.dashboardService.lastUpdated();
    if (!iso) return null;
    return new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  });

  readonly kpis = computed<DashboardKpi[]>(() => {
    const k = this.dashboardData()?.kpis;
    if (!k) return [];
    return [
      { id: 'active-devices', label: 'Aktif Cihaz', value: k.activeDevices, unit: '', change: 0, trend: 'neutral', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/></svg>', color: '#3b82f6', route: '/app/device-incidents' },
      { id: 'personnel', label: 'Aktif Personel', value: k.totalPersonnel, unit: 'kişi', change: 0, trend: 'neutral', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>', color: '#14b8a6', route: '/app/employees' },
      { id: 'on-duty', label: 'Görev Başında', value: k.onDutyPersonnel, unit: 'kişi', change: 0, trend: 'neutral', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>', color: '#8b5cf6', route: '/app/live-tracking', hint: k.onDutyPersonnel === 0 ? 'Şu anda aktif vardiya bulunmuyor' : `Bugün ${k.todayAssignments} atama planlandı` },
      { id: 'pending-shifts', label: 'Onay Bekleyen Vardiya', value: k.pendingShifts, unit: '', change: 0, trend: 'neutral', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/></svg>', color: '#f59e0b', route: '/app/approval-center', hint: k.pendingShifts === 0 ? 'Onay bekleyen vardiya yok' : undefined },
      { id: 'incidents', label: 'Aktif Arıza', value: k.activeIncidents, unit: '', change: 0, trend: 'neutral', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>', color: '#ef4444', route: '/app/device-incidents', hint: k.activeIncidents === 0 ? 'Açık arıza kaydı yok' : undefined },
      { id: 'training-expiry', label: 'Sertifika Uyarısı', value: k.trainingExpiries, unit: 'kişi', change: 0, trend: 'neutral', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>', color: '#f97316', route: '/app/employees', hint: k.trainingExpiries === 0 ? 'Sertifika uyarısı yok' : `${k.trainingExpired} süresi geçti · ${k.trainingDue30} 30 gün içinde` },
      { id: 'missing-shifts', label: 'Boş Vardiya', value: k.totalMissing, unit: '', change: 0, trend: 'neutral', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>', color: '#eab308', route: '/app/approval-center', hint: k.totalMissing === 0 ? 'Boş vardiya yok' : 'Bugün için atanmamış slotlar' },
      { id: 'swaps', label: 'Bekleyen Takas', value: k.pendingSwaps, unit: '', change: 0, trend: 'neutral', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>', color: '#06b6d4', route: '/app/swap-requests', hint: k.pendingSwaps === 0 ? 'Bekleyen takas yok' : undefined },
    ];
  });

  readonly alerts = computed<DashboardAlert[]>(() => {
    const data = this.dashboardData();
    if (!data) return [];
    return data.alerts.map((a, i) => ({
      id: `alert-${i}`,
      type: a.type,
      title: a.title,
      description: a.description,
      time: a.time,
      action: a.action,
    }));
  });

  readonly upcomingShifts = computed(() => {
    const data = this.dashboardData();
    if (!data || !data.upcomingShifts.length) return [];
    return data.upcomingShifts.map(s => ({
      id: s.id,
      day: s.day,
      month: new Date(s.date + 'T00:00:00').toLocaleDateString('tr-TR', { month: 'short' }).replace('.', ''),
      role: `${s.personnelName}${s.unitName ? ` · ${s.unitName}` : ''}`,
      start: s.startTime,
      end: s.endTime,
      status: s.isConfirmed ? ('success' as const) : ('warning' as const),
      statusLabel: s.isConfirmed ? 'Onaylandı' : 'Onay Bekliyor',
      shiftLabel: SHIFT_TYPE_LABELS[s.shiftType] || s.shiftType,
    }));
  });

  readonly quickActions = computed(() => [
    { id: 'report', label: 'Arıza Bildir', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>', color: '#ef4444', route: '/app/device-incidents' },
    { id: 'swap', label: 'Vardiya Takas', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>', color: '#8b5cf6', route: '/app/swap-requests' },
    { id: 'leave', label: 'İzin Talebi', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>', color: '#14b8a6', route: '/app/leave-management' },
    { id: 'handover', label: 'Devir Teslim', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>', color: '#f97316', route: '/app/handover-notes' },
    { id: 'employees', label: 'Personel', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>', color: '#3b82f6', route: '/app/employees' },
    { id: 'reports', label: 'Raporlar', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>', color: '#06b6d4', route: '/app/reports' },
  ]);

  readonly unitSummary = computed<DashboardUnit[]>(() => {
    const data = this.dashboardData();
    if (!data) return [];
    const config: Record<string, { label: string; color: string; icon: string; route: string }> = {
      mr: { label: 'MR', color: '#3b82f6', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>', route: '/app/mr-plan' },
      bt: { label: 'BT', color: '#14b8a6', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/></svg>', route: '/app/bt-plan' },
      rontgen: { label: 'Röntgen', color: '#f97316', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/></svg>', route: '/app/rontgen-plan' },
      nukleer: { label: 'Nükleer Tıp', color: '#22c55e', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/></svg>', route: '/app/nukleer-tip-plan' },
      onkoloji: { label: 'Radyasyon Onkolojisi', color: '#ec4899', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2v20M2 12h20"/></svg>', route: '/app/onkoloji-plan' },
      supervizor: { label: 'Süpervizör', color: '#64748b', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/></svg>', route: '/app/supervizor-plan' },
    };
    return data.unitSummary
      .filter(u => config[u.type])
      .map(u => ({
        id: u.unitId,
        label: config[u.type].label,
        color: config[u.type].color,
        icon: config[u.type].icon,
        activeDevices: u.activeDevices,
        staffCount: u.staffCount,
        occupancy: u.occupancy,
        missingAssignments: u.missingAssignments,
        route: config[u.type].route,
      }));
  });

  ngOnInit(): void {
    this.refresh();
    this.autoRefresh = setInterval(() => {
      if (!this.isLoading()) this.refresh();
    }, AUTO_REFRESH_MS);
  }

  ngOnDestroy(): void {
    if (this.autoRefresh) clearInterval(this.autoRefresh);
  }

  refresh(): void {
    this.dashboardService.loadDashboard().subscribe();
  }

  navigate(route: string): void {
    this.router.navigateByUrl(route);
  }
}
