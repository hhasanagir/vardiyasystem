import { Component, inject, signal, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { AttendanceService, type TodayAttendance } from '../../services/attendance.service';

@Component({
  selector: 'app-floating-actions',
  standalone: true,
  imports: [CommonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './floating-actions.component.html',
  styleUrl: './floating-actions.component.scss',
})
export class FloatingActionsComponent implements OnInit, OnDestroy {
  private router = inject(Router);
  private attendanceService = inject(AttendanceService);
  protected isOpen = signal(false);
  protected todayStatus = signal<TodayAttendance | null>(null);
  protected elapsedTime = signal('00:00:00');
  private timer: ReturnType<typeof setInterval> | null = null;

  ngOnInit() {
    this.loadStatus();
  }

  ngOnDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  protected statusColor(): string {
    const s = this.todayStatus();
    if (!s || s.status === 'none') return '#3b82f6';
    if (s.status === 'active') return '#4ade80';
    return '#64748b';
  }

  toggle() {
    this.isOpen.update(v => !v);
    if (this.isOpen()) this.loadStatus();
  }

  private loadStatus() {
    this.attendanceService.getToday().subscribe(s => {
      this.todayStatus.set(s);
      if (s.status === 'active' && s.clockIn) {
        this.startTimer(s.clockIn);
      }
    });
  }

  private startTimer(clockIn: string) {
    if (this.timer) clearInterval(this.timer);
    const update = () => {
      const start = new Date(clockIn).getTime();
      const diff = Date.now() - start;
      if (diff <= 0) { this.elapsedTime.set('00:00:00'); return; }
      const h = Math.floor(diff / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      this.elapsedTime.set(`${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`);
    };
    update();
    this.timer = setInterval(update, 1000);
  }

  clockIn() {
    this.attendanceService.clockIn().subscribe(() => {
      this.loadStatus();
      this.isOpen.set(false);
    });
  }

  clockOut() {
    this.attendanceService.clockOut().subscribe(() => {
      this.loadStatus();
      this.isOpen.set(false);
    });
  }

  protected showDeviceStatus() {
    this.isOpen.set(false);
    this.router.navigate(['/app/dashboard'], { fragment: 'device-status' });
  }
}
