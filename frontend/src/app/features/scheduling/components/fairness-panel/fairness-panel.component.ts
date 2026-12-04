import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ScheduleStore } from '../../store/schedule.store';

@Component({
  selector: 'app-fairness-panel',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fairness-panel.component.html',
  styleUrl: './fairness-panel.component.scss',
})
export class FairnessPanelComponent {
  private readonly store = inject(ScheduleStore);
  get fairness() { return this.store.validationResult()?.fairness ?? this.store.fairnessResult(); }

  getBarColor(score: number): string {
    if (score >= 90) return '#10b981';
    if (score >= 70) return '#f59e0b';
    return '#ef4444';
  }
}
