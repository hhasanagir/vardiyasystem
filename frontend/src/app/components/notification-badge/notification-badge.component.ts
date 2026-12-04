import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { NotificationCenterService } from '../../services/notification-center.service';

@Component({
  selector: 'app-notification-badge',
  standalone: true,
  imports: [CommonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notification-badge.component.html',
  styleUrl: './notification-badge.component.scss',
})
export class NotificationBadgeComponent {
  service = inject(NotificationCenterService);
}
