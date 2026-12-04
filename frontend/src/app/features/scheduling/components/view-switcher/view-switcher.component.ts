import { Component, output, signal, ChangeDetectionStrategy } from '@angular/core';

export type ViewMode = 'grid' | 'personnel' | 'device' | 'coverage' | 'conflicts' | 'mobile-day';

@Component({
  selector: 'app-view-switcher',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './view-switcher.component.html',
  styleUrl: './view-switcher.component.scss',
})
export class ViewSwitcherComponent {
  readonly activeView = signal<ViewMode>('grid');
  readonly viewChange = output<ViewMode>();

  readonly views = [
    { id: 'grid' as ViewMode, label: 'Tablo', icon: '\u25A6' },
    { id: 'personnel' as ViewMode, label: 'Personel', icon: '\u263A' },
    { id: 'device' as ViewMode, label: 'Cihaz', icon: '\u2699' },
    { id: 'conflicts' as ViewMode, label: 'Çakışmalar', icon: '\u26A0' },
  ];

  onSelect(view: ViewMode): void {
    this.activeView.set(view);
    this.viewChange.emit(view);
  }
}
