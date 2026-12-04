import { Component, inject, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { ScheduleStore } from '../../store/schedule.store';
import { getDaysInMonth, SHIFT_TYPE_LABELS, SHIFT_TYPE_COLORS, type GridDay } from '../../utils/grid-utils';
import type { AssignmentDTO } from '../../models';

@Component({
  selector: 'app-mobile-day-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mobile-day-view.component.html',
  styleUrl: './mobile-day-view.component.scss',
})
export class MobileDayViewComponent {
  private readonly store = inject(ScheduleStore);

  readonly currentIdx = signal(0);

  readonly days = computed(() => {
    const s = this.store.schedule();
    if (!s) return [];
    return getDaysInMonth(s.year, s.month);
  });

  readonly currentDay = computed<GridDay | null>(() => this.days()[this.currentIdx()] ?? null);

  readonly currentDayAssignments = computed((): AssignmentDTO[] => {
    const day = this.currentDay();
    if (!day) return [];
    return this.store.assignments().filter(a => a.date === day.date);
  });

  prevDay(): void {
    this.currentIdx.update(i => Math.max(0, i - 1));
  }

  nextDay(): void {
    this.currentIdx.update(i => Math.min(this.days().length - 1, i + 1));
  }

  getLabel(type: string): string {
    return SHIFT_TYPE_LABELS[type] ?? type;
  }

  getColor(type: string): string {
    return SHIFT_TYPE_COLORS[type] ?? '#94a3b8';
  }
}
