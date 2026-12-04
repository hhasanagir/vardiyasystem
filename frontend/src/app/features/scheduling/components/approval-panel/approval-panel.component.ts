import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { ScheduleStore } from '../../store/schedule.store';

@Component({
  selector: 'app-approval-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './approval-panel.component.html',
  styleUrl: './approval-panel.component.scss',
})
export class ApprovalPanelComponent {
  private readonly store = inject(ScheduleStore);
  get approval() { return this.store.approvalData(); }

  formatDate(date: string | null): string {
    if (!date) return '';
    try {
      return new Date(date).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return date;
    }
  }
}
