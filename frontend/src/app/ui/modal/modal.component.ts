import { Component, input, output, ChangeDetectionStrategy, HostListener } from '@angular/core';
import { FocusTrapDirective } from '../../core/directives/focus-trap.directive';
import { trigger, transition, style, animate } from '@angular/animations';

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';

@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [FocusTrapDirective],
  animations: [
    trigger('overlay', [
      transition(':enter', [style({ opacity: 0 }), animate('200ms ease-out', style({ opacity: 1 }))]),
      transition(':leave', [animate('150ms ease-in', style({ opacity: 0 }))]),
    ]),
    trigger('panel', [
      transition(':enter', [style({ opacity: 0, scale: 0.96, y: 20 }), animate('200ms ease-out', style({ opacity: 1, scale: 1, y: 0 }))]),
      transition(':leave', [animate('150ms ease-in', style({ opacity: 0, scale: 0.96 }))]),
    ]),
  ],
  templateUrl: './modal.component.html',
  styleUrl: './modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModalComponent {
  readonly visible = input(false);
  readonly title = input('');
  readonly size = input<ModalSize>('md');
  readonly closeOnOverlay = input(true);
  readonly showFooter = input(true);
  readonly close = output<void>();

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.visible()) this.close.emit();
  }
}
