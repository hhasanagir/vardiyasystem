import { Component, inject, OnInit, OnDestroy, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../core/api/api.service';
import { WebSocketService } from '../../services/websocket.service';
import { AuthService } from '../../services/auth.service';
import { Subscription } from 'rxjs';

interface SnapshotData {
  timestamp: string;
  activeStaff: { count: number; total: number };
  devices: { online: number; offline: number; total: number };
  openIncidents: { count: number };
  criticalAlerts: { count: number; items: Array<{ id: string; issueType: string; description: string; reportedAt: string }> };
  missingStaffing: { count: number };
  pendingSwapRequests: { count: number };
  attendance: { clockedIn: number; clockedOut: number; notClocked: number; total: number };
  coveragePercent: number;
}

@Component({
  selector: 'app-command-center',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './command-center.component.html',
  styleUrl: './command-center.component.scss',
})
export class CommandCenterComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private ws = inject(WebSocketService);
  private auth = inject(AuthService);
  private clockInterval: ReturnType<typeof setInterval> | null = null;
  private refreshInterval: ReturnType<typeof setInterval> | null = null;
  private wsSubs: Subscription[] = [];

  protected data = signal<SnapshotData | null>(null);
  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected isFullscreen = signal(false);
  protected lastUpdate = signal<string | null>(null);
  protected currentTime = signal('');
  protected currentDate = signal('');
  protected orgName = signal('');

  protected readonly autoRefreshInterval = 15;

  protected readonly footerStatus = computed(() => {
    if (this.error()) return { css: 'error', label: 'Snapshot alınamadı' };
    if (this.data()) return { css: 'online', label: 'Sistem Çevrimiçi' };
    if (this.loading()) return { css: 'connecting', label: 'Bağlanıyor' };
    return { css: 'offline', label: 'Kurum kapsamı yok' };
  });

  protected readonly liveBadgeLabel = computed(() => {
    const css = this.footerStatus().css;
    return css === 'online' ? 'CANLI' : css === 'connecting' ? 'BAĞLANIYOR' : 'VERİ YOK';
  });

  protected staffPercent = computed(() => {
    const d = this.data();
    if (!d || d.activeStaff.total === 0) return 0;
    return Math.round((d.activeStaff.count / d.activeStaff.total) * 100);
  });

  ngOnInit() {
    this.setOrgName();
    this.updateClock();
    this.clockInterval = setInterval(() => this.updateClock(), 15000);
    this.loadSnapshot();
    this.refreshInterval = setInterval(() => this.loadSnapshot(), this.autoRefreshInterval * 1000);
    this.watchWebSocket();
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
  }

  ngOnDestroy() {
    if (this.clockInterval) clearInterval(this.clockInterval);
    if (this.refreshInterval) clearInterval(this.refreshInterval);
    this.wsSubs.forEach(s => s.unsubscribe());
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
  }

  private setOrgName() {
    const user = this.auth.user();
    this.orgName.set(user?.organization?.name || user?.organizationId || '');
  }

  private updateClock() {
    const now = new Date();
    this.currentTime.set(now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
    this.currentDate.set(now.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }));
  }

  private watchWebSocket() {
    this.wsSubs.push(
      this.ws.notification$.subscribe(() => this.loadSnapshot()),
    );
    this.wsSubs.push(
      this.ws.alert$.subscribe(() => this.loadSnapshot()),
      this.ws.presenceUpdates$.subscribe(() => this.loadSnapshot()),
    );
  }

  protected loadSnapshot() {
    const orgId = this.getOrgId();
    if (!orgId) { this.loading.set(false); return; }
    this.api.get<SnapshotData>(`/command-center/snapshot`).subscribe({
      next: (res) => {
        this.data.set(res);
        this.lastUpdate.set(new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
        this.loading.set(false);
        this.error.set(null);
      },
      error: () => {
        this.error.set('Snapshot yüklenemedi');
        this.loading.set(false);
      },
    });
  }

  protected refresh() { this.loadSnapshot(); }

  protected toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }

  private onFullscreenChange = () => {
    this.isFullscreen.set(!!document.fullscreenElement);
  };

  private getOrgId(): string {
    const user = this.auth.user();
    if (user?.organizationId) return user.organizationId;
    try {
      const token = this.auth.getToken();
      if (token) {
        const payload = JSON.parse(atob(token.split('.')[1]));
        return payload?.organizationId || '';
      }
    } catch { /* ignore */ }
    return '';
  }
}
