import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SummaryStats } from './firevibe-summary.models';

@Component({
  selector: 'app-firevibe-summary',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './firevibe-summary.component.html',
  styleUrl: './firevibe-summary.component.scss',
})
export class FirevibeSummaryComponent {
  readonly summary = input.required<SummaryStats>();
}
