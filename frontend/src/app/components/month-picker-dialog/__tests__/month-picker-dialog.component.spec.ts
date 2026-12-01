import { ɵSIGNAL } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { resolveComponentResources } from '../../../../../node_modules/@angular/core/fesm2022/_debug_node-chunk.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MonthPickerDialogComponent, type MonthSelection } from '../month-picker-dialog.component';

/**
 * Wave 2 extract — the plan page month-picker dialog now lives in its own
 * standalone component. This locks the dialog contract: it opens on the values
 * the parent supplies, offers the same year/month options, emits the selection
 * on confirm and closes through every dismissal path.
 *
 * The Vitest suite runs Angular in JIT mode, which (unlike AOT) does not know
 * about `input()` signal metadata, so a host-template binding cannot be used.
 * We write the initial values into the input signal nodes directly before the
 * first change detection, the same way Angular's own input writer does.
 */
function collectFiles(dir: string, map: Map<string, string>): void {
  for (const entry of readdirSync(dir)) {
    const p = resolve(dir, entry);
    if (statSync(p).isDirectory()) {
      collectFiles(p, map);
    } else {
      map.set(entry, p);
    }
  }
}

type SignalNode<T> = Record<symbol, { value: T }>;

async function render(
  initialMonth: number,
  initialYear: number,
): Promise<ComponentFixture<MonthPickerDialogComponent>> {
  const fixture = TestBed.createComponent(MonthPickerDialogComponent);
  const component = fixture.componentInstance;
  (component.initialMonth as unknown as SignalNode<number>)[ɵSIGNAL as unknown as symbol].value = initialMonth;
  (component.initialYear as unknown as SignalNode<number>)[ɵSIGNAL as unknown as symbol].value = initialYear;
  fixture.detectChanges();
  // NgModel writes its initial value from a resolved-promise microtask, after
  // the options exist. Flush it so the first assertion sees the real selection.
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

function selectValue(fixture: ComponentFixture<MonthPickerDialogComponent>, name: string): string {
  return (fixture.nativeElement.querySelector(`select[name="${name}"]`) as HTMLSelectElement).value;
}

function optionTexts(fixture: ComponentFixture<MonthPickerDialogComponent>, name: string): string[] {
  const select = fixture.nativeElement.querySelector(`select[name="${name}"]`) as HTMLSelectElement;
  return Array.from(select.options).map((option) => option.textContent?.trim() ?? '');
}

function choose(fixture: ComponentFixture<MonthPickerDialogComponent>, name: string, value: string): void {
  const select = fixture.nativeElement.querySelector(`select[name="${name}"]`) as HTMLSelectElement;
  select.value = value;
  select.dispatchEvent(new Event('change'));
  fixture.detectChanges();
}

describe('MonthPickerDialogComponent', () => {
  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const srcDir = resolve(here, '..', '..', '..');
    const byName = new Map<string, string>();
    collectFiles(srcDir, byName);
    try {
      (MonthPickerDialogComponent as unknown as { ɵcmp?: unknown }).ɵcmp;
    } catch {
      /* expected: resources not yet resolved on first def access */
    }
    await resolveComponentResources((url: string) => {
      const filename = url.split('/').pop() ?? url;
      const target = byName.get(filename);
      if (!target) {
        throw new Error(`MonthPickerDialog spec: cannot locate resource file for '${url}' under ${srcDir}`);
      }
      return Promise.resolve(readFileSync(target, 'utf8'));
    });
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MonthPickerDialogComponent],
    }).compileComponents();
  });

  it('opens on the month and year supplied by the parent', async () => {
    const fixture = await render(5, 2026);

    expect(selectValue(fixture, 'planPickerMonth')).toBe('5');
    expect(selectValue(fixture, 'planPickerYear')).toBe('2026');
  });

  it('offers the same year range and Turkish month labels', async () => {
    const fixture = await render(1, 2026);

    expect(optionTexts(fixture, 'planPickerYear')).toEqual(['2024', '2025', '2026', '2027', '2028']);
    expect(optionTexts(fixture, 'planPickerMonth')).toEqual([
      'Ocak',
      'Şubat',
      'Mart',
      'Nisan',
      'Mayıs',
      'Haziran',
      'Temmuz',
      'Ağustos',
      'Eylül',
      'Ekim',
      'Kasım',
      'Aralık',
    ]);
  });

  it('emits the chosen month and year when confirmed', async () => {
    const fixture = await render(5, 2026);
    const selections: MonthSelection[] = [];
    fixture.componentInstance.confirmed.subscribe((selection) => selections.push(selection));

    choose(fixture, 'planPickerMonth', '7');
    choose(fixture, 'planPickerYear', '2028');
    (fixture.nativeElement.querySelector('.btn-primary') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(selections).toEqual([{ month: 7, year: 2028 }]);
  });

  it('closes from the header button, the cancel button and the overlay', async () => {
    const fixture = await render(5, 2026);
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);

    (fixture.nativeElement.querySelector('.close-btn') as HTMLButtonElement).click();
    expect(closed).toBe(1);

    (fixture.nativeElement.querySelector('.btn-secondary') as HTMLButtonElement).click();
    expect(closed).toBe(2);

    (fixture.nativeElement.querySelector('.dialog-overlay') as HTMLElement).click();
    expect(closed).toBe(3);
  });

  it('does not close when the dialog panel itself is clicked', async () => {
    const fixture = await render(5, 2026);
    let closed = 0;
    fixture.componentInstance.closed.subscribe(() => closed++);

    (fixture.nativeElement.querySelector('.month-picker-panel') as HTMLElement).click();
    expect(closed).toBe(0);
  });
});
