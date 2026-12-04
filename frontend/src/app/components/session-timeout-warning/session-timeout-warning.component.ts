import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SessionTimeoutService } from '../../services/session-timeout.service';

@Component({
  selector: 'app-session-timeout-warning',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './session-timeout-warning.component.html',
  styleUrl: './session-timeout-warning.component.scss',
})
export class SessionTimeoutWarningComponent {
  protected sessionTimeout = inject(SessionTimeoutService);
}
