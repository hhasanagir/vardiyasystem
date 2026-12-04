import { Component, inject, ChangeDetectionStrategy, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ScheduleStore } from '../../store/schedule.store';

@Component({
  selector: 'app-publish-dialog',
  standalone: true,
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './publish-dialog.component.html',
  styleUrl: './publish-dialog.component.scss',
})
export class PublishDialogComponent {
  private readonly store = inject(ScheduleStore);

  readonly open = signal(false);
  readonly close = output<void>();
  readonly confirm = output<void>();
  readonly publishing = signal(false);

  readonly version = () => this.store.version();
  readonly assignmentCount = () => this.store.assignmentCount();
  readonly score = () => this.store.overallScore();
  readonly hardViolations = () => this.store.hardViolationCount();
  readonly softViolations = () => this.store.softViolationCount();

  onConfirm(): void {
    this.publishing.set(true);
    this.store.setPublishing(true);
    this.confirm.emit();
  }

  openDialog(): void {
    this.open.set(true);
    this.publishing.set(false);
    this.store.setPublishing(false);
  }

  onClose(): void {
    this.open.set(false);
    this.publishing.set(false);
    this.store.setPublishing(false);
    this.close.emit();
  }

  reset(): void {
    this.open.set(false);
    this.publishing.set(false);
    this.store.setPublishing(false);
  }
}
