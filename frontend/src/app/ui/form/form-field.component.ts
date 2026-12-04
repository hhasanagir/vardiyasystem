import { Component, input, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-form-field',
  standalone: true,
  templateUrl: './form-field.component.html',
  styleUrl: './form-field.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FormFieldComponent {
  readonly label = input('');
  readonly for = input('');
  readonly required = input(false);
  readonly error = input('');
  readonly hint = input('');
  readonly disabled = input(false);
  readonly charCount = input(0);
  readonly maxLength = input(0);
}
