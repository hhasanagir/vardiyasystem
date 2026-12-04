import { Component, ChangeDetectionStrategy } from '@angular/core';

/**
 * P2-13 — Bu görünüm artık kurgusal "Kademe / coverage%" sunmaz.
 *
 * Persist edilmiş asgari kadro gereksinimi modeli yoktur; doluluk oranı
 * hesaplanamaz. Backend coverage doğrulama gate'i korunur, ancak kullanıcıya
 * otoriter bir oran gösterilmez.
 */
@Component({
  selector: 'app-coverage-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './coverage-view.component.html',
  styleUrl: './coverage-view.component.scss',
})
export class CoverageViewComponent {}
