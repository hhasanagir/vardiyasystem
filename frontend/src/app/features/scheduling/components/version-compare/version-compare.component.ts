import { Component, inject, input, output, signal, ChangeDetectionStrategy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ScheduleApiService } from '../../services/schedule-api.service';
import type { VersionSnapshot, VersionDiff } from '../../models';

@Component({
  selector: 'app-version-compare',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './version-compare.component.html',
  styleUrl: './version-compare.component.scss',
})
export class VersionCompareComponent implements OnInit {
  private readonly api = inject(ScheduleApiService);
  readonly scheduleId = input.required<string>();
  readonly currentVersion = input.required<number>();
  readonly close = output<void>();

  readonly fromVersion = signal(0);
  readonly toVersion = signal(0);
  readonly loading = signal(false);
  readonly diff = signal<VersionDiff | null>(null);
  readonly availableVersions = signal<number[]>([]);

  ngOnInit(): void {
    const v = this.currentVersion();
    const versions: number[] = [];
    for (let i = v; i >= 1; i--) versions.push(i);
    this.availableVersions.set(versions);
    if (versions.length >= 2) {
      this.fromVersion.set(versions[1]);
      this.toVersion.set(versions[0]);
    }
  }

  onCompare(): void {
    const id = this.scheduleId();
    const from = this.fromVersion();
    const to = this.toVersion();
    if (!id || from === to) return;

    this.loading.set(true);
    let fromData: VersionSnapshot | null = null;
    let toData: VersionSnapshot | null = null;

    this.api.getVersion(id, from).subscribe({
      next: (data) => {
        fromData = data;
        this.api.getVersion(id, to).subscribe({
          next: (data2) => {
            toData = data2;
            this.diff.set(this.computeDiff(fromData!, toData!));
            this.loading.set(false);
          },
          error: () => this.loading.set(false),
        });
      },
      error: () => this.loading.set(false),
    });
  }

  private computeDiff(from: VersionSnapshot, to: VersionSnapshot): VersionDiff {
    const fromAssignments = from.data.assignments;
    const toAssignments = to.data.assignments;

    const fromMap = new Map(fromAssignments.map(a => [a.id, a]));
    const toMap = new Map(toAssignments.map(a => [a.id, a]));

    const added = toAssignments.filter(a => !fromMap.has(a.id));
    const removed = fromAssignments.filter(a => !toMap.has(a.id));
    const modified: VersionDiff['modified'] = [];

    for (const [id, toA] of toMap) {
      const fromA = fromMap.get(id);
      if (!fromA) continue;
      if (fromA.shiftType !== toA.shiftType) {
        modified.push({ assignmentId: id, personnelName: toA.personnelName, date: toA.date, field: 'shiftType', oldValue: fromA.shiftType, newValue: toA.shiftType });
      }
      if (fromA.deviceId !== toA.deviceId) {
        modified.push({ assignmentId: id, personnelName: toA.personnelName, date: toA.date, field: 'deviceId', oldValue: fromA.deviceCode ?? '', newValue: toA.deviceCode ?? '' });
      }
      if (fromA.date !== toA.date) {
        modified.push({ assignmentId: id, personnelName: toA.personnelName, date: toA.date, field: 'date', oldValue: fromA.date, newValue: toA.date });
      }
    }

    return { fromVersion: from.version, toVersion: to.version, added, removed, modified, totalChanges: added.length + removed.length + modified.length };
  }
}
