import { Component, Input, Output, EventEmitter, ChangeDetectionStrategy } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import type { ScheduleStatus } from '../../models';

@Component({
  selector: 'app-schedule-toolbar',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './schedule-toolbar.component.html',
  styleUrl: './schedule-toolbar.component.scss',
})
export class ScheduleToolbarComponent {
  @Input() scheduleId: string | null = null;
  @Input() status: ScheduleStatus | null = null;
  @Input() version = 0;
  @Input() loading = false;
  @Input() executing = false;
  @Input() isEditable = false;
  @Input() score: number | null = null;
  @Input() generating = false;
  @Input() connectionState: string | null = null;
  @Input() canGenerate = true;
  @Input() canValidate = true;
  @Input() canSubmit = true;
  @Input() canApprove = true;
  @Input() canReject = true;
  @Input() canPublish = true;
  @Input() canArchive = true;
  @Input() canRevert = true;

  @Output() unitChange = new EventEmitter<string>();
  @Output() monthChange = new EventEmitter<{ month: number; year: number }>();
  @Output() validate = new EventEmitter<void>();
  @Output() submitReview = new EventEmitter<void>();
  @Output() approve = new EventEmitter<void>();
  @Output() reject = new EventEmitter<void>();
  @Output() publish = new EventEmitter<void>();
  @Output() archive = new EventEmitter<void>();
  @Output() revertToDraft = new EventEmitter<void>();
  @Output() rollback = new EventEmitter<number>();
  @Output() refresh = new EventEmitter<void>();
  @Output() generate = new EventEmitter<void>();

  get statusLabel(): string {
    const labels: Record<string, string> = {
      draft: 'Taslak',
      generated: 'Üretildi',
      validated: 'Doğrulandı',
      under_review: 'İnceleniyor',
      approved: 'Onaylandı',
      published: 'Yayında',
      archived: 'Arşiv',
      rejected: 'Reddedildi',
    };
    return labels[this.status ?? ''] ?? this.status ?? '';
  }

  get connectionLabel(): string {
    const labels: Record<string, string> = {
      connecting: 'Bağlanıyor...',
      disconnected: 'Bağlantı yok',
    };
    return labels[this.connectionState ?? ''] ?? '';
  }
}
