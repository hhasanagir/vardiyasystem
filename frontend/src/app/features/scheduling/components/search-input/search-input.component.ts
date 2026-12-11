import { Component, output, linkedSignal, ChangeDetectionStrategy, inject, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, debounceTime, distinctUntilChanged, takeUntil } from 'rxjs';
import { ScheduleStore } from '../../store/schedule.store';

@Component({
  selector: 'app-search-input',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './search-input.component.html',
  styleUrl: './search-input.component.scss',
})
export class SearchInputComponent implements OnDestroy {
  private readonly store = inject(ScheduleStore);
  private readonly search$ = new Subject<string>();
  private readonly destroy$ = new Subject<void>();

  // Mirrors the store so a restored view state (from persisted filters) shows
  // in the box, while local typing stays responsive until the debounce commits.
  readonly searchTerm = linkedSignal(() => this.store.searchTerm());
  readonly searchChange = output<string>();

  constructor() {
    this.search$.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      takeUntil(this.destroy$),
    ).subscribe(term => {
      this.store.setSearchTerm(term);
      this.searchChange.emit(term);
    });
  }

  onInput(value: string): void {
    this.searchTerm.set(value);
    this.search$.next(value);
  }

  clear(): void {
    this.searchTerm.set('');
    this.store.setSearchTerm('');
    this.searchChange.emit('');
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
