import { Component, inject, OnInit, signal, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { WebSocketService } from '../../services/websocket.service';
import { ApiService } from '../../services/api.service';

interface LiveShift {
  id: string;
  unit: string;
  device: string;
  shiftType: 'Gündüz' | 'Gece' | 'Aktif';
  personnel: { id: string; name: string; fatigue: number };
  status: 'active' | 'completed' | 'upcoming';
  startTime: string;
  endTime: string;
  progress: number;
}

@Component({
  selector: 'app-live-tracking',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  templateUrl: './live-tracking.component.html',
  styleUrl: './live-tracking.component.scss',
})
export class LiveTrackingComponent implements OnInit, OnDestroy {
  private ws = inject(WebSocketService);
  private api = inject(ApiService);

  currentTime = signal('');
  currentDate = signal('');
  liveShifts = signal<LiveShift[]>([]);

  units = signal([
    { id: 'mr', name: 'MR', color: '#3b82f6', totalCount: 8, activeCount: 6, utilization: 75 },
    { id: 'bt', name: 'BT', color: '#14b8a6', totalCount: 7, activeCount: 5, utilization: 71 },
    { id: 'rontgen', name: 'Röntgen', color: '#f97316', totalCount: 25, activeCount: 18, utilization: 72 },
    { id: 'nukleer', name: 'Nükleer', color: '#22c55e', totalCount: 4, activeCount: 3, utilization: 75 },
    { id: 'onkoloji', name: 'Radyasyon Onkoloji', color: '#ec4899', totalCount: 4, activeCount: 3, utilization: 87 },
  ]);

  private clockInterval: ReturnType<typeof setInterval> | null = null;

  ngOnInit() {
    this.updateClock();
    this.clockInterval = setInterval(() => this.updateClock(), 1000);
    this.loadShifts();
    this.subscribeToUpdates();
  }

  ngOnDestroy() {
    if (this.clockInterval) clearInterval(this.clockInterval);
    if (this.updateSub) this.updateSub.unsubscribe();
  }

  updateClock() {
    const now = new Date();
    this.currentTime.set(now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }));
    this.currentDate.set(now.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }));
  }

  loadShifts() {
    this.api.get<LiveShift[]>('/shifts/live').subscribe({
      next: (data) => this.liveShifts.set(data),
      error: () => {
        this.liveShifts.set([]);
      }
    });
  }

  private updateSub: Subscription | null = null;

  subscribeToUpdates() {
    this.updateSub = this.ws.scheduleUpdates$.subscribe(() => {
      // Schedule update received
    });
  }

  getShiftColor(type: string): string {
    const colors: Record<string, string> = {
      'Gündüz': '#3b82f6',
      'Gece': '#8b5cf6',
      'Aktif': '#10b981'
    };
    return colors[type] || '#6366f1';
  }

  getUnitLabel(unit: string): string {
    const labels: Record<string, string> = { mr: 'MR', bt: 'BT', rontgen: 'RÖ', nukleer: 'NT', onkoloji: 'RÖO' };
    return labels[unit] || unit.toUpperCase();
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = { active: 'Aktif', completed: 'Tamamlandı', upcoming: 'Yaklaşan' };
    return labels[status] || status;
  }

  getDuration(shift: LiveShift): number {
    const start = parseInt(shift.startTime.split(':')[0]);
    const end = parseInt(shift.endTime.split(':')[0]);
    return end - start;
  }
}
