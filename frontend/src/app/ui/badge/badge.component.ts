import { Component, input, ChangeDetectionStrategy } from '@angular/core';

export type BadgeSeverity = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

@Component({
  selector: 'app-badge',
  standalone: true,
  templateUrl: './badge.component.html',
  styleUrl: './badge.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BadgeComponent {
  readonly severity = input<BadgeSeverity>('neutral');
  readonly pulse = input(false);
  readonly dot = input(false);
}
