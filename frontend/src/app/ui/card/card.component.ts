import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { SkeletonComponent } from '../skeleton/skeleton.component';

@Component({
  selector: 'app-card',
  standalone: true,
  imports: [SkeletonComponent],
  templateUrl: './card.component.html',
  styleUrl: './card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardComponent {
  readonly header = input('');
  readonly subtitle = input('');
  readonly footer = input('');
  readonly clickable = input(false);
  readonly loading = input(false);
}
