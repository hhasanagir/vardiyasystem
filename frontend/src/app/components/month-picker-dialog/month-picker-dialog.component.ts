import { ChangeDetectionStrategy, Component, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface MonthSelection {
  month: number;
  year: number;
}

/**
 * Month selector dialog used by the plan page. It owns the overlay, the year and
 * month selects and the confirm/cancel actions. The parent supplies the values
 * the dialog opens on and receives the user's selection.
 */
@Component({
  selector: 'app-month-picker-dialog',
  standalone: true,
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './month-picker-dialog.component.html',
  styleUrl: './month-picker-dialog.component.scss',
})
export class MonthPickerDialogComponent implements OnInit {
  /** Month the dialog opens on. */
  readonly initialMonth = input.required<number>();
  /** Year the dialog opens on. */
  readonly initialYear = input.required<number>();

  readonly closed = output<void>();
  readonly confirmed = output<MonthSelection>();

  readonly pickerMonth = signal(1);
  readonly pickerYear = signal(2026);

  readonly years = [2024, 2025, 2026, 2027, 2028];
  readonly months = [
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
  ];

  ngOnInit(): void {
    this.pickerMonth.set(this.initialMonth());
    this.pickerYear.set(this.initialYear());
  }

  close(): void {
    this.closed.emit();
  }

  confirm(): void {
    this.confirmed.emit({ month: this.pickerMonth(), year: this.pickerYear() });
  }
}
