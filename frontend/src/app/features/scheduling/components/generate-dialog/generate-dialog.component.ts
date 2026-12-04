import { Component, inject, ChangeDetectionStrategy, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { EMPTY, catchError, finalize, switchMap, tap } from 'rxjs';
import { ScheduleStore } from '../../store/schedule.store';
import { ScheduleCommandService } from '../../services/schedule-command.service';
import { ScheduleService } from '../../../../services/schedule.service';
import { RbacService } from '../../../../services/rbac.service';
import type { GenerationConfiguration } from '../../models';

@Component({
  selector: 'app-generate-dialog',
  standalone: true,
  imports: [FormsModule, DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './generate-dialog.component.html',
  styleUrl: './generate-dialog.component.scss',
})
export class GenerateDialogComponent {
  private readonly store = inject(ScheduleStore);
  private readonly cmd = inject(ScheduleCommandService);
  private readonly scheduleService = inject(ScheduleService);
  private readonly rbac = inject(RbacService);

  readonly open = signal(false);
  readonly close = output<void>();
  readonly resultReady = output<void>();

  readonly generating = signal(false);
  readonly resultMode = signal(false);
  readonly resultAssignments = signal(0);
  readonly resultViolations = signal(0);
  readonly resultWarnings = signal(0);
  readonly resultScore = signal(0);
  readonly resultTime = signal(0);
  readonly resultAlgorithm = signal('');
  readonly error = signal<string | null>(null);

  config = signal<GenerationConfiguration>({
    algorithm: 'optimization',
    seed: 0,
    maxIterations: 0,
    fairnessMode: 'balanced',
    allowOvertime: false,
    maxConsecutiveDays: 6,
    minRestHours: 11,
    version: '1.0',
  });

  includeNightShifts = true;
  maxOvertime = 20;

  async onGenerate(): Promise<void> {
    const schedule = this.store.schedule();
    const scheduleId = schedule?.id;
    if (!schedule || !scheduleId) return;

    this.error.set(null);

    // Fail closed: an unresolved unit type must never reach the generation API.
    const unitType = await this.rbac.resolveUnitTypeById(schedule.unitId);
    if (!unitType) {
      this.error.set('Planın birim tipi çözümlenemedi; üretim yapılmadı.');
      return;
    }

    this.generating.set(true);
    this.store.setGenerating(true);
    const startedAt = Date.now();

    this.scheduleService.generateSchedule({
      unitType,
      month: schedule.month,
      year: schedule.year,
      fairnessMode: 'balanced',
      maxOvertime: this.maxOvertime,
      includeNightShifts: this.includeNightShifts,
      minRestHours: this.config().minRestHours,
      maxConsecutiveDays: this.config().maxConsecutiveDays,
    }).pipe(
      switchMap(preview => {
        const assignments = Array.isArray(preview?.assignments) ? preview.assignments : [];
        if (assignments.length === 0) {
          throw new Error('Üretilen vardiya bulunamadı; plan değiştirilmedi.');
        }
        return this.scheduleService.applyGeneratedSchedule(
          scheduleId, assignments, schedule.version,
        ).pipe(
          switchMap(() => this.cmd.loadSchedule(scheduleId)),
          switchMap(() => this.cmd.validate(scheduleId)),
          tap(result => {
            // Real server numbers only: no synthetic duration/count.
            this.resultAssignments.set(this.store.assignmentCount());
            this.resultViolations.set(result.hardViolations.total);
            this.resultWarnings.set(result.softViolations.total);
            this.resultScore.set(result.score.overall);
            this.resultTime.set((Date.now() - startedAt) / 1000);
            this.resultAlgorithm.set('genetik optimizasyon');
            this.resultMode.set(true);
            this.resultReady.emit();
          }),
        );
      }),
      catchError(err => {
        this.error.set(err?.message || 'Üretim başarısız; plan değiştirilmedi.');
        return EMPTY;
      }),
      finalize(() => {
        this.generating.set(false);
        this.store.setGenerating(false);
      }),
    ).subscribe();
  }

  onRegenerate(): void {
    this.error.set(null);
    this.resultMode.set(false);
  }

  openDialog(): void {
    this.open.set(true);
    this.resultMode.set(false);
    this.generating.set(false);
    this.error.set(null);
  }

  onClose(): void {
    this.open.set(false);
    this.generating.set(false);
    this.store.setGenerating(false);
    this.resultMode.set(false);
    this.error.set(null);
    this.close.emit();
  }
}
