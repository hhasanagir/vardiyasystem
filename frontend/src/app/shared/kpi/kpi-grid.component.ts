import { Component, input, output, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { KpiCardComponent } from './kpi-card.component';
import { KpiCardData, KpiSize } from './kpi-card.types';

@Component({
  selector: 'app-kpi-grid',
  standalone: true,
  imports: [CommonModule, KpiCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kpi-grid.component.html',
  styleUrl: './kpi-grid.component.scss',
})
export class KpiGridComponent {
  readonly kpis = input.required<KpiCardData[]>();
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly emptyMessage = input('Henüz veri bulunmuyor');
  readonly size = input<KpiSize>('md');
  readonly skeletonCount = input(4);
  readonly retry = output<void>();

  readonly skeletonArray = computed(() => Array.from({ length: this.skeletonCount() }, (_, i) => i));
}
