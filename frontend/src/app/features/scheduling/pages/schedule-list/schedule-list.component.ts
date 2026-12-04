import { Component, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { CardModule } from 'primeng/card';
import { TooltipModule } from 'primeng/tooltip';
import { ScheduleApiService } from '../../services/schedule-api.service';
import type { Schedule, ScheduleStatus } from '../../models';

@Component({
  selector: 'app-schedule-list',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, TableModule, ButtonModule, TagModule, CardModule, TooltipModule],
  templateUrl: './schedule-list.component.html',
  styleUrl: './schedule-list.component.scss',
})
export class ScheduleListComponent implements OnInit {
  private readonly api = inject(ScheduleApiService);
  private readonly router = inject(Router);

  readonly schedules = signal<Schedule[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  private readonly unitLabels: Record<string, string> = {
    mr: 'MR',
    bt: 'BT',
    rontgen: 'Röntgen',
    nukleer: 'Nükleer Tıp',
    onkoloji: 'Radyasyon Onkolojisi',
    supervizor: 'Süpervizör',
  };

  private readonly monthNames = [
    '', 'Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran',
    'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'
  ];

  private readonly statusLabels: Record<ScheduleStatus, string> = {
    draft: 'Taslak',
    generated: 'Oluşturuldu',
    validated: 'Doğrulandı',
    under_review: 'İncelemede',
    approved: 'Onaylandı',
    published: 'Yayınlandı',
    archived: 'Arşivlendi',
    rejected: 'Reddedildi',
  };

  private readonly statusSeverities: Record<ScheduleStatus, 'info' | 'warn' | 'success' | 'danger' | 'secondary'> = {
    draft: 'info',
    generated: 'info',
    validated: 'success',
    under_review: 'warn',
    approved: 'success',
    published: 'success',
    archived: 'secondary',
    rejected: 'danger',
  };

  ngOnInit(): void {
    this.loadSchedules();
  }

  unitLabel(unitId: string): string {
    return this.unitLabels[unitId] || unitId;
  }

  monthName(month: number): string {
    return this.monthNames[month] || String(month);
  }

  statusLabel(status: ScheduleStatus): string {
    return this.statusLabels[status] || status;
  }

  statusSeverity(status: ScheduleStatus): 'info' | 'warn' | 'success' | 'danger' | 'secondary' {
    return this.statusSeverities[status] || 'info';
  }

  openSchedule(schedule: Schedule): void {
    this.router.navigate(['/app/schedules', schedule.unitId, schedule.year, schedule.month]);
  }

  refresh(): void {
    this.loadSchedules();
  }

  private loadSchedules(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.list().subscribe({
      next: (schedules) => {
        this.schedules.set(schedules);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.message || 'Planlar yüklenemedi');
        this.loading.set(false);
      },
    });
  }
}
