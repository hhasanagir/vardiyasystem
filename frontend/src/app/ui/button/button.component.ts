import { Component, input, computed, ChangeDetectionStrategy } from '@angular/core';
import { SafeHtmlPipe } from '../../shared/pipes/safe-html.pipe';

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

@Component({
  selector: 'button[appButton], a[appButton]',
  standalone: true,
  imports: [SafeHtmlPipe],
  templateUrl: './button.component.html',
  host: {
    '[class]': 'hostClasses()',
    '[attr.disabled]': 'disabled() || loading() ? true : null',
    '[attr.aria-disabled]': 'disabled() || loading()',
    '[attr.aria-busy]': 'loading()',
  },
  styleUrl: './button.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ButtonComponent {
  readonly variant = input<ButtonVariant>('primary');
  readonly size = input<ButtonSize>('md');
  readonly loading = input(false);
  readonly disabled = input(false);
  readonly iconRight = input('');

  readonly hostClasses = computed(() => {
    const base = 'btn';
    const variant = this.variant();
    const size = this.size();
    const classes: string[] = [base, `btn-${variant}`, `btn-${size}`];
    return classes.join(' ');
  });

  // Styling is applied via global CSS using these classes
}
