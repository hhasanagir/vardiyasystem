import { Component, inject, ChangeDetectionStrategy, OnInit, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import { ScheduleStore } from '../../store/schedule.store';
import { ScheduleApiService } from '../../services/schedule-api.service';
import { ScheduleCommandService } from '../../services/schedule-command.service';
import { VersionCompareComponent } from '../version-compare/version-compare.component';
import { mapSnapshotsToVersions, type VersionListItem } from './version-panel.mapper';

@Component({
  selector: 'app-version-panel',
  standalone: true,
  imports: [VersionCompareComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './version-panel.component.html',
  styleUrl: './version-panel.component.scss',
})
export class VersionPanelComponent implements OnInit {
  readonly store = inject(ScheduleStore);
  private readonly api = inject(ScheduleApiService);
  private readonly cmd = inject(ScheduleCommandService);

  readonly showCompare = signal(false);
  readonly selectedVersion = signal<number | null>(null);
  readonly versionItems = signal<VersionListItem[]>([]);
  readonly historyError = signal<string | null>(null);

  get currentVersion(): number { return this.store.version(); }

  ngOnInit(): void {
    const id = this.store.scheduleId();
    const current = this.currentVersion;
    if (!id || current <= 0) return;

    const versions: number[] = [];
    for (let i = current; i >= 1; i--) versions.push(i);

    forkJoin(versions.map(version => this.api.getVersion(id, version))).subscribe({
      next: snapshots => {
        this.versionItems.set(
          mapSnapshotsToVersions(versions, snapshots, this.store.status() ?? undefined),
        );
        this.historyError.set(null);
      },
      error: () => {
        this.versionItems.set([{
          num: current,
          status: this.store.status() ?? 'draft',
          meta: 'Geçmiş sürüm kaydı okunamadı',
        }]);
        this.historyError.set('Geçmiş sürüm kayıtları yüklenemedi.');
      },
    });
  }

  onSelectVersion(num: number): void {
    this.selectedVersion.update(current => current === num ? null : num);
  }

  onRollback(targetVersion: number, event: Event): void {
    event.stopPropagation();
    const id = this.store.scheduleId();
    if (id && confirm(`v${targetVersion}'e geri almak istediğinize emin misiniz?`)) {
      this.cmd.rollback(id, targetVersion, 'Kullanıcı tarafından geri alındı').subscribe();
    }
  }
}
