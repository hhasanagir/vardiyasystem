import {
  Component,
  Input,
  ChangeDetectionStrategy,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { ScheduleStore } from '../../store/schedule.store';
import {
  buildBulkPreview,
  buildBulkShiftChanges,
  type BulkUpdateChanges,
  type BulkUpdatePreview,
} from '../../utils/bulk-edit';
import {
  DEFAULT_QUICK_ASSIGN_SHIFT,
  QUICK_ASSIGN_SHIFTS,
  resolveQuickAssignShift,
} from '../../utils/quick-assign';

type BulkMode = 'idle' | 'shift' | 'remove';

/**
 * Bar shown while assignments are multi-selected. It previews the effect of a
 * bulk shift change or a bulk remove without touching the server, and only
 * emits an apply event after an explicit confirmation (the discard guard).
 */
@Component({
  selector: 'app-bulk-edit-bar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bulk-edit-bar.component.html',
  styleUrl: './bulk-edit-bar.component.scss',
})
export class BulkEditBarComponent {
  private readonly store = inject(ScheduleStore);

  @Input() executing = false;

  readonly applyUpdate = output<BulkUpdateChanges>();
  readonly applyRemove = output<void>();
  readonly dismiss = output<void>();

  readonly count = this.store.selectedAssignmentCount;
  readonly shifts = QUICK_ASSIGN_SHIFTS;
  readonly selectedShift = signal(DEFAULT_QUICK_ASSIGN_SHIFT);
  readonly mode = signal<BulkMode>('idle');
  readonly preview = signal<BulkUpdatePreview | null>(null);

  readonly shiftLabel = computed(() => resolveQuickAssignShift(this.selectedShift()).label);
  readonly previewChangedCount = computed(() => this.preview()?.changed.length ?? 0);
  readonly hasVisibleAssignments = computed(() => this.store.filteredAssignments().length > 0);

  onShiftChange(value: string): void {
    this.selectedShift.set(value);
    if (this.mode() === 'shift') this.recomputeShiftPreview();
  }

  selectAll(): void {
    this.resetPreview();
    this.store.setAssignmentSelection(this.store.filteredAssignments().map(a => a.id));
  }

  clearSelection(): void {
    this.resetPreview();
    this.dismiss.emit();
    this.store.clearAssignmentSelection();
  }

  openShiftPreview(): void {
    this.mode.set('shift');
    this.recomputeShiftPreview();
  }

  openRemovePreview(): void {
    this.mode.set('remove');
    this.preview.set(null);
  }

  cancelPreview(): void {
    this.resetPreview();
  }

  confirm(): void {
    if (this.mode() === 'shift') {
      this.applyUpdate.emit(buildBulkShiftChanges(this.selectedShift()));
    } else if (this.mode() === 'remove') {
      this.applyRemove.emit();
    }
    this.resetPreview();
  }

  private recomputeShiftPreview(): void {
    const schedule = this.store.schedule();
    if (!schedule) {
      this.preview.set(null);
      return;
    }
    this.preview.set(buildBulkPreview(
      schedule.assignments,
      this.store.selectedAssignmentIds(),
      buildBulkShiftChanges(this.selectedShift()),
    ));
  }

  private resetPreview(): void {
    this.mode.set('idle');
    this.preview.set(null);
  }
}
