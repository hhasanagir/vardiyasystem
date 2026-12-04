import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ScheduleStore } from '../../store/schedule.store';

@Component({
  selector: 'app-validation-panel',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './validation-panel.component.html',
  styleUrl: './validation-panel.component.scss',
})
export class ValidationPanelComponent {
  private readonly store = inject(ScheduleStore);

  get validation() { return this.store.validationResult(); }

  get restPercent(): number {
    const v = this.validation;
    if (!v) return 0;
    const minRest = v.fatigue.minRestHours;
    return minRest >= 11 ? 100 : Math.round((minRest / 11) * 100);
  }
}
