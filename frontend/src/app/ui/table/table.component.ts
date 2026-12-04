import { Component, input, output, computed, signal, ChangeDetectionStrategy, TemplateRef, ContentChild, ViewEncapsulation } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ScrollingModule } from '@angular/cdk/scrolling';
import { EmptyStateComponent } from '../empty-state/empty-state.component';

export interface TableColumn {
  key: string;
  header: string;
  sortable?: boolean;
  hideable?: boolean;
  hidden?: boolean;
  width?: string;
  cellClass?: string;
}

@Component({
  selector: 'app-table',
  standalone: true,
  imports: [CommonModule, ScrollingModule, EmptyStateComponent],
  templateUrl: './table.component.html',
  styleUrl: './table.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableComponent<T extends Record<string, unknown>> {
  readonly data = input.required<T[]>();
  readonly columns = input.required<TableColumn[]>();
  readonly loading = input(false);
  readonly skeleton = input(true);
  readonly selectable = input(false);
  readonly virtualScroll = input(false);
  readonly maxHeight = input('none');
  readonly paginator = input(false);
  readonly pageSize = input(20);
  readonly emptyTitle = input('Kayıt bulunamadı');
  readonly emptyDescription = input('');
  readonly ariaLabel = input('Veri tablosu');
  readonly trackByFn = input<((index: number, item: T) => unknown) | undefined>(undefined);
  readonly rowClick = output<T>();
  readonly selectionChange = output<T[]>();

  @ContentChild('cell') cellTemplate?: TemplateRef<{ $implicit: T }>;

  readonly page = signal(0);
  readonly sortKey = signal('');
  readonly sortDir = signal<'asc' | 'desc'>('asc');
  readonly selectedItems = signal<T[]>([]);
  readonly selectedSet = computed(() => new Set(this.selectedItems()));

  readonly visibleColumns = computed(() => this.columns().filter(c => !c.hidden));
  readonly totalPages = computed(() => Math.ceil(this.data().length / this.pageSize()));
  readonly allSelected = computed(() => this.data().length > 0 && this.selectedItems().length === this.data().length);

  resolveTrackBy(index: number, item: T): unknown {
    return this.trackByFn()?.(index, item) ?? index;
  }
  trackByIndex(index: number): number { return index; }
  colTrackBy(_index: number, col: TableColumn): string { return col.key; }

  isSelected(row: T): boolean { return this.selectedSet().has(row); }

  toggleRow(row: T): void {
    this.selectedItems.update(items => {
      const set = new Set(items);
      if (set.has(row)) { set.delete(row); } else { set.add(row); }
      return Array.from(set);
    });
    this.selectionChange.emit(this.selectedItems());
  }

  toggleAll(): void {
    if (this.allSelected()) {
      this.selectedItems.set([]);
    } else {
      this.selectedItems.set([...this.data()]);
    }
    this.selectionChange.emit(this.selectedItems());
  }

  sort(key: string): void {
    if (this.sortKey() === key) {
      this.sortDir.update(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(key);
      this.sortDir.set('asc');
    }
  }
}
