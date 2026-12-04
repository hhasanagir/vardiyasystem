import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { ScheduleStore, type ConnectionState } from '../../store/schedule.store';

@Component({
  selector: 'app-connection-indicator',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './connection-indicator.component.html',
  styleUrl: './connection-indicator.component.scss',
})
export class ConnectionIndicatorComponent {
  private readonly store = inject(ScheduleStore);
  readonly connectionState = this.store.connectionState;

  get label(): string {
    const labels: Record<ConnectionState, string> = {
      connecting: 'Bağlanıyor...',
      connected: '',
      disconnected: 'Çevrimdışı — kritik işlemler askıya alındı',
    };
    return labels[this.connectionState()];
  }
}
