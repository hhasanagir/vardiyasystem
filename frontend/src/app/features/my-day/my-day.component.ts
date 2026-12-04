import { Component, inject, OnInit, OnDestroy, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ScheduleService, MyDayDashboardResponse, MyDayTask } from '../../services/schedule.service';
import { AttendanceService } from '../../services/attendance.service';
import { ShiftTasksService } from '../../services/shift-tasks.service';

@Component({
  selector: 'app-my-day',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './my-day.component.html',
  styleUrl: './my-day.component.scss',
})
export class MyDayComponent implements OnInit, OnDestroy {
  private scheduleService = inject(ScheduleService);
  private attendanceService = inject(AttendanceService);
  private shiftTasksService = inject(ShiftTasksService);
  private router = inject(Router);

  protected loading = signal(false);
  protected error = signal<string | null>(null);
  protected data = signal<MyDayDashboardResponse | null>(null);
  protected shiftProgress = signal(0);
  protected elapsedTime = signal('00:00:00');
  protected countdownStr = signal('');
  protected tasks = signal<MyDayTask[]>([]);
  protected remainingHours = signal('0');

  private dayLabels = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private attendanceTimer: ReturnType<typeof setInterval> | null = null;
  private progressTimer: ReturnType<typeof setInterval> | null = null;

  ngOnInit() {
    this.refresh();
  }

  ngOnDestroy() {
    if (this.countdownTimer) clearInterval(this.countdownTimer);
    if (this.attendanceTimer) clearInterval(this.attendanceTimer);
    if (this.progressTimer) clearInterval(this.progressTimer);
  }

  protected refresh() {
    this.loading.set(true);
    this.error.set(null);

    this.scheduleService.getMyDayDashboard().subscribe({
      next: (res) => {
        this.data.set(res);
        this.tasks.set(res.tasks || []);
        if (res.shift) {
          this.calcShiftProgress(res.shift.startTime, res.shift.endTime);
        }
        if (res.attendance?.status === 'active' && res.attendance.clockIn) {
          this.startAttendanceTimer(res.attendance.clockIn);
        }
        if (res.nextShift) {
          this.startCountdown(res.nextShift.date, res.nextShift.startTime);
        }
        this.remainingHours.set(String(res.remainingHours ?? 0));
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.message || 'Veriler yüklenemedi');
        this.loading.set(false);
      },
    });
  }

  protected toggleTask(task: MyDayTask) {
    if (task.status === 'completed') return;
    this.shiftTasksService.updateTaskStatus(task.id, 'completed').subscribe({
      next: () => {
        this.tasks.update(tasks =>
          tasks.map(t => t.id === task.id ? { ...t, status: 'completed' as const, completedAt: new Date().toISOString() } : t)
        );
        this.data.update(d => {
          if (!d) return d;
          const completed = this.tasks().filter(t => t.status === 'completed').length;
          const total = this.tasks().length;
          return { ...d, tasks: this.tasks(), taskProgress: { completed, total, percentage: total > 0 ? Math.round(completed / total * 100) : 0 } };
        });
      },
    });
  }

  protected clockIn() {
    this.attendanceService.clockIn().subscribe({
      next: () => { this.refresh(); },
    });
  }

  protected clockOut() {
    this.attendanceService.clockOut().subscribe({
      next: () => { this.refresh(); },
    });
  }

  protected goToSchedule() {
    this.router.navigate(['/app/my-shifts']);
  }

  protected goToSwap() {
    this.router.navigate(['/app/swap-requests']);
  }

  protected goToIncident() {
    this.router.navigate(['/app/device-incidents']);
  }

  protected goToHandover() {
    this.router.navigate(['/app/handover-notes']);
  }

  private startCountdown(date: string, startTime: string) {
    if (this.countdownTimer) clearInterval(this.countdownTimer);
    this.updateCountdown(date, startTime);
    this.countdownTimer = setInterval(() => this.updateCountdown(date, startTime), 60000);
  }

  private updateCountdown(date: string, startTime: string) {
    const now = new Date();
    const [h, m] = startTime.split(':').map(Number);
    const target = new Date(date);
    target.setHours(h, m, 0, 0);
    const diffMs = target.getTime() - now.getTime();
    if (diffMs <= 0) { this.countdownStr.set('Başladı'); return; }
    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs % 86400000) / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    if (days > 0) this.countdownStr.set(`${days}g ${hours}s ${mins}d kaldı`);
    else if (hours > 0) this.countdownStr.set(`${hours}s ${mins}d kaldı`);
    else this.countdownStr.set(`${mins}d kaldı`);
  }

  private calcShiftProgress(startTime: string, endTime: string) {
    const now = new Date();
    const [sh, sm] = startTime.split(':').map(Number);
    const [eh, em] = endTime.split(':').map(Number);
    const start = new Date(); start.setHours(sh, sm, 0, 0);
    const end = new Date(); end.setHours(eh, em, 0, 0);
    const total = end.getTime() - start.getTime();
    const elapsed = now.getTime() - start.getTime();
    if (total <= 0 || elapsed < 0) { this.shiftProgress.set(0); return; }
    this.shiftProgress.set(Math.min(100, Math.max(0, Math.round((elapsed / total) * 100))));
    if (this.progressTimer) clearInterval(this.progressTimer);
    this.progressTimer = setInterval(() => {
      const now2 = new Date();
      const elapsed2 = now2.getTime() - start.getTime();
      this.shiftProgress.set(Math.min(100, Math.max(0, Math.round((elapsed2 / total) * 100))));
    }, 60000);
  }

  private startAttendanceTimer(clockIn: string) {
    if (this.attendanceTimer) clearInterval(this.attendanceTimer);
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
    this.attendanceTimer = setInterval(update, 1000);
  }

  protected getDayName(date: string): string {
    return this.dayLabels[new Date(date).getDay()];
  }

  protected formatDate(date: string): string {
    return new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  }

  protected formatRelative(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'şimdi';
    if (mins < 60) return `${mins}dk önce`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}sa önce`;
    return `${Math.floor(hours / 24)}g önce`;
  }
}