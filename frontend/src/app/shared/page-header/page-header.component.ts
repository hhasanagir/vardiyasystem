import { Component, inject, input, output, computed, ChangeDetectionStrategy } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { PageContext } from './page-header.types';

@Component({
  selector: 'app-page-header',
  standalone: true,
  imports: [CommonModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './page-header.component.html',
  styleUrl: './page-header.component.scss',
})
export class PageHeaderComponent {
  readonly context = input<PageContext | null>(null);
  readonly actionClick = output<string>();
  private sanitizer = inject(DomSanitizer);

  readonly visibleActions = computed(() => {
    const ctx = this.context();
    if (!ctx?.actions) return [];
    return ctx.actions.filter(a => a.visible !== false);
  });

  sanitizeIcon(icon: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(icon);
  }
}
