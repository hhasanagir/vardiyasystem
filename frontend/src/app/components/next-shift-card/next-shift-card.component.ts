import { Component, inject, computed, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-next-shift-card',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './next-shift-card.component.html',
  styleUrl: './next-shift-card.component.scss',
})
export class NextShiftCardComponent {
  private router = inject(Router);
  protected authService = inject(AuthService);

  protected nextTechnician = signal('Ahmet Yılmaz');
  protected assignedDevice = signal('MR-1');

  protected nextShiftLabel = computed(() => {
    const hour = new Date().getHours();
    if (hour < 14) return 'Akşam';
    if (hour < 22) return 'Gece';
    return 'Sabah';
  });

  protected shiftTime = computed(() => {
    switch (this.nextShiftLabel()) {
      case 'Akşam': return '14:00 - 22:00';
      case 'Gece': return '22:00 - 06:00';
      case 'Sabah': return '06:00 - 14:00';
      default: return '';
    }
  });

  protected nextInitial = computed(() => {
    const name = this.nextTechnician();
    const parts = name.split(' ');
    return parts.map(p => p[0]).join('');
  });

  protected goToHandover(): void {
    this.router.navigate(['/app/handover-notes']);
  }
}
