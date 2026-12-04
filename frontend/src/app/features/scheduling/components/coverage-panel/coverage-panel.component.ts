import { Component, ChangeDetectionStrategy } from '@angular/core';

/**
 * P2-13 — Bu panel artık kurgusal "Kademe Analizi / coverage%" sunmaz.
 *
 * Persist edilmiş asgari kadro gereksinimi modeli yoktur; cihaz bazlı doluluk
 * ve "eksik tarih" listeleri gerçek bir gereksinime dayanmadığı için kaldırıldı.
 * Backend coverage doğrulama gate'i korunur.
 */
@Component({
  selector: 'app-coverage-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './coverage-panel.component.html',
  styleUrl: './coverage-panel.component.scss',
})
export class CoveragePanelComponent {}
