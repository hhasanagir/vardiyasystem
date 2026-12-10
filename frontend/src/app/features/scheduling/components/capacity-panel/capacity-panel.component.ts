import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { catchError, of, tap } from 'rxjs';
import { ScheduleStore } from '../../store/schedule.store';
import { ScheduleApiService } from '../../services/schedule-api.service';
import {
  barWidth,
  competencyGap,
  competencyTone,
  coverageTone,
  formatHours,
  personnelStatusLabel,
  tierLabel,
  tierRank,
  utilizationTone,
} from './capacity-view.mapper';
import type {
  CapacityPersonReport,
  CapacityTierReport,
  ScheduleCapacityReport,
} from '../../models';

/**
 * Faz 3 — professional capacity / KPI panel.
 *
 * Reads the single-source report from `GET /schedules-ddd/:id/capacity` (Faz 2).
 * Shows coverage, per-tier capacity, competency gaps and per-person monthly
 * load. Nothing is inferred on the client; missing data is shown as missing.
 */
@Component({
  selector: 'app-capacity-panel',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './capacity-panel.component.html',
  styleUrl: './capacity-panel.component.scss',
})
export class CapacityPanelComponent {
  private readonly store = inject(ScheduleStore);
  private readonly api = inject(ScheduleApiService);

  readonly scheduleId = computed(() => this.store.scheduleId());
  readonly report = computed(() => this.store.capacity());
  readonly loading = computed(() => this.store.capacityLoading());
  readonly error = computed(() => this.store.capacityError());
  readonly rows = computed(() =>
    [...(this.store.capacity()?.tiers ?? [])].sort(
      (a, b) => tierRank(a.personnelType) - tierRank(b.personnelType),
    ),
  );
  readonly personnel = computed(() =>
    [...(this.store.capacity()?.personnel ?? [])].sort((a, b) => {
      const rank = tierRank(a.personnelType) - tierRank(b.personnelType);
      return rank !== 0 ? rank : a.name.localeCompare(b.name, 'tr');
    }),
  );
  readonly competencyRows = computed(
    () =>
      [...(this.store.capacity()?.competency.deviceRequirements ?? [])].sort(
        (a, b) => b.requiredByDeviceCount - a.requiredByDeviceCount,
      ),
  );

  readonly hasReport = computed(() => this.report() !== null);

  refresh(): void {
    const id = this.store.scheduleId();
    if (!id) return;
    this.store.setCapacityLoading(true);
    this.api
      .getCapacity(id)
      .pipe(
        tap((report) => this.store.setCapacity(report)),
        catchError((err: unknown) => {
          const message =
            (err as { message?: string })?.message ?? 'Kapasite raporu yüklenemedi';
          this.store.setCapacityError(message);
          return of(null);
        }),
      )
      .subscribe();
  }

  tierLabel = tierLabel;
  coverageTone = coverageTone;
  utilizationTone = utilizationTone;
  competencyTone = competencyTone;
  competencyGap = competencyGap;
  formatHours = formatHours;
  barWidth = barWidth;
  personnelStatusLabel = personnelStatusLabel;

  tierTrack(_: number, tier: CapacityTierReport): string {
    return tier.personnelType;
  }

  personTrack(_: number, person: CapacityPersonReport): string {
    return person.personnelId;
  }

  skillTrack(_: number, row: { skill: string }): string {
    return row.skill;
  }

  /** Number of people with no competency data at all. */
  missingCompetency(): number {
    return this.report()?.competency.personnelWithoutCompetencyData ?? 0;
  }

  /** Skills where device demand outnumbers actual holders. */
  shortfalls(): number {
    return this.competencyRows().filter(
      (r) => r.personnelWithSkillCount < r.requiredByDeviceCount,
    ).length;
  }

  periodLabel(): string {
    const r: ScheduleCapacityReport | null = this.report();
    if (!r) return '';
    return `${r.year} / ${String(r.month).padStart(2, '0')}`;
  }
}
