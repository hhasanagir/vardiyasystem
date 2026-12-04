import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { ScrollPanelModule } from 'primeng/scrollpanel';

export interface ConflictViolation {
  rule?: string;
  code?: string;
  severity?: string;
  message?: string;
  isOverrideAllowed?: boolean;
}

export interface ConflictDetails {
  message: string;
  violations?: ConflictViolation[];
  hasBlocking?: boolean;
  canOverride?: boolean;
  serverVersion?: number;
  localVersion?: number;
  scheduleId?: string;
}

@Component({
  selector: 'app-conflict-dialog',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule,
    DialogModule, ButtonModule, TagModule, ScrollPanelModule,
  ],
  templateUrl: './conflict-dialog.component.html',
  styleUrl: './conflict-dialog.component.scss',
})
export class ConflictDialogComponent {
  @Input() visible = false;
  @Input() details: ConflictDetails | null = null;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() reload = new EventEmitter<void>();

  severityOf(severity?: string): 'success' | 'warn' | 'danger' | 'info' | 'secondary' {
    switch ((severity || '').toUpperCase()) {
      case 'BLOCKING': return 'danger';
      case 'WARNING': return 'warn';
      case 'WARN': return 'warn';
      case 'INFO': return 'info';
      default: return 'info';
    }
  }

  close(): void {
    this.visibleChange.emit(false);
  }

  onHide(): void {
    this.visibleChange.emit(false);
  }
}
