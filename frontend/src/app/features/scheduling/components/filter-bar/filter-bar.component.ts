import { Component, inject, signal, output, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ScheduleStore } from '../../store/schedule.store';

export interface ScheduleFilters {
  personnelIds: string[];
  deviceIds: string[];
  shiftTypes: string[];
  status: string | null;
  hasConflict: boolean | null;
  qualification: string | null;
}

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

  readonly selectedPersonnel = signal<string[]>([]);
  readonly selectedDevices = signal<string[]>([]);
  readonly selectedShifts = signal<string[]>([]);
  readonly conflictFilter = signal<string>('');

  readonly personnelOptions = this.store.uniquePersonnel;
  readonly deviceOptions = this.store.uniqueDevices;

  hasActiveFilters(): boolean {
    return this.selectedPersonnel().length > 0 ||
      this.selectedDevices().length > 0 ||
      this.selectedShifts().length > 0 ||
      this.conflictFilter() !== '';
  }

  onPersonnelChange(ids: string[]): void {
    this.selectedPersonnel.set(ids);
    this.emitFilter();
  }

  onDeviceChange(ids: string[]): void {
    this.selectedDevices.set(ids);
    this.emitFilter();
  }

  onShiftChange(types: string[]): void {
    this.selectedShifts.set(types);
    this.emitFilter();
  }

  onConflictChange(value: string): void {
    this.conflictFilter.set(value);
    this.emitFilter();
  }

  clearAll(): void {
    this.selectedPersonnel.set([]);
    this.selectedDevices.set([]);
    this.selectedShifts.set([]);
    this.conflictFilter.set('');
    this.emitFilter();
  }

  private emitFilter(): void {
    this.filterChange.emit({
      personnelIds: this.selectedPersonnel(),
      deviceIds: this.selectedDevices(),
      shiftTypes: this.selectedShifts(),
      status: null,
      hasConflict: this.conflictFilter() === 'conflict' ? true : this.conflictFilter() === 'clean' ? false : null,
      qualification: null,
    });
  }
}
