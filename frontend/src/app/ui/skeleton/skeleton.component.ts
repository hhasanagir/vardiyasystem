import { Component, input, ChangeDetectionStrategy } from '@angular/core';

export type SkeletonVariant = 'text' | 'card' | 'table-row' | 'avatar' | 'chart' | 'kpi';

@Component({
  selector: 'app-skeleton',
  standalone: true,
  templateUrl: './skeleton.component.html',
  styleUrl: './skeleton.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkeletonComponent {
  readonly variant = input<SkeletonVariant>('text');
  readonly width = input('100%');
  readonly height = input('auto');
  readonly radius = input('var(--radius-md)');
}
