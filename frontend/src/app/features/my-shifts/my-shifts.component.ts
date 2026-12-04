import { Component, inject, OnInit, signal, ChangeDetectionStrategy, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ScheduleService, MyShift, MySummaryResponse } from '../../services/schedule.service';
import { getShiftTypeLabel } from '../../domain/enums';

@Component({
  selector: 'app-my-shifts',
  standalone: true,
  imports: [CommonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './my-shifts.component.html',
  styleUrl: './my-shifts.component.scss',
})
export class MyShiftsComponent implements OnInit {
  private scheduleService = inject(ScheduleService);
  protected loading = signal(false);
  protected error = signal<string | null>(null);
  protected summary = signal<MySummaryResponse['summary']>({ totalShifts: 0, totalHours: 0, nightShifts: 0, weekendShifts: 0, overtimeHours: 0 });
  protected todayShift = signal<MyShift | null>(null);
  protected weekShifts = signal<MyShift[]>([]);
  protected upcomingShifts = signal<MyShift[]>([]);

  private dayLabels = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  protected pulling = signal(false);
  protected pullDistance = signal(0);
  private touchStartY = 0;
  private touchMoveY = 0;

  ngOnInit() {
    this.refresh();
  }

  @HostListener('touchstart', ['$event'])
  onTouchStart(e: TouchEvent) {
    if (window.scrollY === 0) {
      this.touchStartY = e.touches[0].clientY;
      this.pulling.set(true);
    }
  }

  @HostListener('touchmove', ['$event'])
  onTouchMove(e: TouchEvent) {
    if (!this.pulling()) return;
    this.touchMoveY = e.touches[0].clientY;
    const dist = Math.max(0, this.touchMoveY - this.touchStartY);
    this.pullDistance.set(Math.min(dist, 80));
  }

  @HostListener('touchend')
  onTouchEnd() {
    if (this.pulling() && this.pullDistance() > 60) {
      this.refresh();
    }
    this.pulling.set(false);
    this.pullDistance.set(0);
  }

  protected refresh() {
    this.loading.set(true);
    this.error.set(null);
    this.scheduleService.getMySummary().subscribe({
      next: (res: MySummaryResponse) => {
        this.todayShift.set(res.today);
        this.weekShifts.set(res.week || []);
        this.upcomingShifts.set(res.upcoming || []);
        this.summary.set(res.summary || { totalShifts: 0, totalHours: 0, nightShifts: 0, weekendShifts: 0, overtimeHours: 0 });
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.message || 'Veriler yüklenemedi');
        this.loading.set(false);
      },
    });
  }

  protected getShiftTypeLabel(type: string): string {
    return getShiftTypeLabel(type);
  }

  protected getDayName(date: string): string {
    const d = new Date(date);
    return this.dayLabels[d.getDay()];
  }

  protected formatDate(date: string): string {
    const d = new Date(date);
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
  }
}
