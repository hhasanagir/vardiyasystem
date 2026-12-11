import { Component, inject, computed, output, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ScheduleStore } from '../../store/schedule.store';
import {
  EMPTY_SCHEDULE_FILTERS,
  hasFilterSelection,
  type ScheduleFilters,
} from '../../models/filter.models';

export type { ScheduleFilters } from '../../models/filter.models';

@Component({
  selector: 'app-filter-bar',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './filter-bar.component.html',
  styleUrl: './filter-bar.component.scss',
})
export class FilterBarComponent {
  private readonly store = inject(ScheduleStore);

  readonly filterChange = output<ScheduleFilters>();

  readonly personnelOptions = this.store.uniquePersonnel;
  readonly deviceOptions = this.store.uniqueDevices;

  readonly selectedPersonnel = computed(() => this.store.filters().personnelIds);
  readonly selectedDevices = computed(() => this.store.filters().deviceIds);
  readonly selectedShifts = computed(() => this.store.filters().shiftTypes);
  readonly conflictFilter = computed(() => {
    const hasConflict = this.store.filters().hasConflict;
    return hasConflict === true ? 'conflict' : hasConflict === false ? 'clean' : '';
  });

  hasActiveFilters(): boolean {
    return hasFilterSelection(this.store.filters());
  }

  onPersonnelChange(ids: string[]): void {
    this.emit({ personnelIds: ids });
  }

  onDeviceChange(ids: string[]): void {
    this.emit({ deviceIds: ids });
  }

  onShiftChange(types: string[]): void {
    this.emit({ shiftTypes: types });
  }

  onConflictChange(value: string): void {
    this.emit({ hasConflict: value === 'conflict' ? true : value === 'clean' ? false : null });
  }

  clearAll(): void {
    this.filterChange.emit({
      ...EMPTY_SCHEDULE_FILTERS,
      personnelIds: [],
      deviceIds: [],
      shiftTypes: [],
    });
  }

  private emit(partial: Partial<ScheduleFilters>): void {
    this.filterChange.emit({ ...this.store.filters(), ...partial });
  }
}
