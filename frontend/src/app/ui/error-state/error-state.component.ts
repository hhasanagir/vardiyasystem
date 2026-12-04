import { Component, input, output, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-error-state',
  standalone: true,
  templateUrl: './error-state.component.html',
  styleUrl: './error-state.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ErrorStateComponent {
  readonly title = input('Bir hata oluştu');
  readonly description = input('');
  readonly details = input('');
  readonly showDetails = input(false);
  readonly retryLabel = input('Tekrar Dene');
  readonly fallbackLabel = input('');
  readonly retry = output<void>();
  readonly fallback = output<void>();
}
