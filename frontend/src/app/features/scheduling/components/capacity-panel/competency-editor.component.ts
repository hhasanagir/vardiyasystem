import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize, forkJoin } from 'rxjs';
import { PersonnelCompetencyService } from '../../services/personnel-competency.service';
import {
  buildCompetencyChanges,
  holdsSkill,
  type EditablePerson,
} from './competency-diff';
import { tierLabel } from './capacity-view.mapper';

/**
 * Faz 4 — manual competency assignment dialog.
 *
 * Opens for ONE required skill and lets an authorized user explicitly mark who
 * holds it. Nothing is pre-selected beyond the real current state, and saving
 * only writes people whose selection actually changed (see `buildCompetencyChanges`).
 */
@Component({
  selector: 'app-competency-editor',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './competency-editor.component.html',
  styleUrl: './competency-editor.component.scss',
})
export class CompetencyEditorComponent implements OnInit {
  private readonly service = inject(PersonnelCompetencyService);

  readonly skill = input.required<string>();
  readonly people = input.required<EditablePerson[]>();
  readonly requiredByDeviceCount = input<number>(0);

  readonly saved = output<number>();
  readonly closed = output<void>();

  readonly selection = signal<ReadonlySet<string>>(new Set());
  readonly search = signal('');
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);

  readonly filteredPeople = computed(() => {
    const term = this.search().trim().toLocaleLowerCase('tr');
    const list = [...this.people()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    if (!term) return list;
    return list.filter((p) => p.name.toLocaleLowerCase('tr').includes(term));
  });

  readonly selectedCount = computed(() => this.selection().size);

  /**
   * Faz 5 — the number of people whose competency state would actually change
   * on save. Mirrors `save()` exactly, so the "unsaved changes" indicator can
   * never disagree with what gets written.
   */
  readonly changeCount = computed(
    () => buildCompetencyChanges(this.people(), this.skill(), this.selection()).length,
  );
  readonly hasUnsavedChanges = computed(() => this.changeCount() > 0);

  readonly tierLabel = tierLabel;

  ngOnInit(): void {
    this.resetFromCurrentState();
  }

  private resetFromCurrentState(): void {
    const skill = this.skill();
    const holders = this.people()
      .filter((p) => holdsSkill(p, skill))
      .map((p) => p.personnelId);
    this.selection.set(new Set(holders));
    this.search.set('');
    this.saveError.set(null);
  }

  isSelected(personnelId: string): boolean {
    return this.selection().has(personnelId);
  }

  toggle(personnelId: string, checked: boolean): void {
    this.selection.update((current) => {
      const next = new Set(current);
      if (checked) next.add(personnelId);
      else next.delete(personnelId);
      return next;
    });
  }

  onSearch(value: string): void {
    this.search.set(value);
  }

  initials(name: string): string {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  }

  cancel(): void {
    if (this.saving()) return;
    if (
      this.hasUnsavedChanges() &&
      !confirm('Kaydedilmemiş değişiklikler var. Vazgeçmek istediğinize emin misiniz?')
    ) {
      return;
    }
    this.closed.emit();
  }

  save(): void {
    if (this.saving()) return;
    const changes = buildCompetencyChanges(this.people(), this.skill(), this.selection());
    if (changes.length === 0) {
      this.closed.emit();
      return;
    }

    this.saveError.set(null);
    this.saving.set(true);
    forkJoin(changes.map((change) => this.service.updateCompetencies(change)))
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        next: () => this.saved.emit(changes.length),
        error: (err: unknown) => {
          const message =
            (err as { message?: string })?.message ??
            'Yetkinlik güncellenemedi. Lütfen tekrar deneyin.';
          this.saveError.set(message);
        },
      });
  }
}
