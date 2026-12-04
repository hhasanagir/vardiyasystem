import { Component, inject, ChangeDetectionStrategy, OnInit, signal } from '@angular/core';
import { ScheduleApiService } from '../../services/schedule-api.service';
import { mapActivitiesToAuditEntries, type AuditEntry } from './audit-panel.mapper';

@Component({
  selector: 'app-audit-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './audit-panel.component.html',
  styleUrl: './audit-panel.component.scss',
})
export class AuditPanelComponent implements OnInit {
  private readonly api = inject(ScheduleApiService);

  readonly entries = signal<AuditEntry[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getActivities(10).subscribe({
      next: activities => {
        this.entries.set(mapActivitiesToAuditEntries(activities));
        this.loading.set(false);
      },
      error: () => {
        this.entries.set([]);
        this.error.set('Denetim kayıtları yüklenemedi.');
        this.loading.set(false);
      },
    });
  }
}
