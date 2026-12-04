import { Component, inject, OnInit, OnDestroy, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { HandoverNotesService, HandoverNote, CreateHandoverNotePayload } from '../../services/handover-notes.service';
import { WebSocketService } from '../../services/websocket.service';
import { AuthService } from '../../services/auth.service';
import { DeviceApiService, Device } from '../../core/api/device-api.service';
import type { UnitType } from '../../domain/enums';

@Component({
  selector: 'app-handover-notes',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './handover-notes.component.html',
  styleUrl: './handover-notes.component.scss',
})
export class HandoverNotesComponent implements OnInit, OnDestroy {
  private handoverNotesService = inject(HandoverNotesService);
  private wsService = inject(WebSocketService);
  private authService = inject(AuthService);
  private deviceApi = inject(DeviceApiService);

  protected currentUser = this.authService.user;
  protected loading = signal(false);
  protected error = signal<string | null>(null);
  protected notes = signal<HandoverNote[]>([]);
  protected unreadCount = signal(0);
  protected expandedId = signal<string | null>(null);
  private wsSub: Subscription | null = null;

  protected filterStatus = signal('');
  protected filterPriority = signal('');

  protected showForm = signal(false);
  protected editingNote = signal<HandoverNote | null>(null);
  protected saving = signal(false);
  protected formTitle = '';
  protected formContent = '';
  protected formPriority: 'info' | 'warning' | 'critical' = 'info';
  protected formShiftType = '';
  protected formDeviceId = '';
  protected formError = signal<string | null>(null);
  protected devices = signal<Device[]>([]);

  ngOnInit() {
    this.refresh();
    this.loadDevices();
    this.wsSub = this.wsService.on<unknown>('handover-note:new').subscribe(() => {
      this.refresh();
    });
  }

  ngOnDestroy() {
    if (this.wsSub) this.wsSub.unsubscribe();
  }

  protected refresh() {
    this.loading.set(true);
    this.error.set(null);

    const params: Record<string, string> = {};
    if (this.filterStatus()) params['status'] = this.filterStatus();
    if (this.filterPriority()) params['priority'] = this.filterPriority();

    this.handoverNotesService.getNotes(params).subscribe({
      next: (res) => {
        this.notes.set(res.data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.message || 'Notlar yüklenemedi');
        this.loading.set(false);
      },
    });

    this.handoverNotesService.getUnreadCount().subscribe({
      next: (res) => this.unreadCount.set(res.count),
      error: () => {},
    });
  }

  private loadDevices() {
    const user = this.currentUser();
    if (!user?.unitId) return;
    this.deviceApi.getDevicesForUnit(user.unitId as UnitType).subscribe({
      next: (devices) => this.devices.set(devices),
      error: () => {},
    });
  }

  protected toggleExpand(id: string) {
    this.expandedId.set(this.expandedId() === id ? null : id);
  }

  protected markAsRead(note: HandoverNote) {
    this.handoverNotesService.markAsRead(note.id).subscribe({
      next: () => this.refresh(),
      error: () => {},
    });
  }

  protected openCreate() {
    this.editingNote.set(null);
    this.formTitle = '';
    this.formContent = '';
    this.formPriority = 'info';
    this.formShiftType = '';
    this.formDeviceId = '';
    this.formError.set(null);
    this.showForm.set(true);
  }

  protected openEdit(note: HandoverNote) {
    this.editingNote.set(note);
    this.formTitle = note.title;
    this.formContent = note.content;
    this.formPriority = note.priority;
    this.formShiftType = note.shiftType || '';
    this.formDeviceId = note.deviceId || '';
    this.formError.set(null);
    this.showForm.set(true);
  }

  protected closeForm() {
    this.showForm.set(false);
    this.editingNote.set(null);
    this.formError.set(null);
  }

  protected saveNote() {
    this.formError.set(null);
    if (!this.formTitle.trim() || !this.formContent.trim()) {
      this.formError.set('Başlık ve içerik zorunludur');
      return;
    }

    this.saving.set(true);
    const editNote = this.editingNote();

    if (editNote) {
      this.handoverNotesService.updateNote(editNote.id, {
        title: this.formTitle.trim(),
        content: this.formContent.trim(),
        priority: this.formPriority,
      }).subscribe({
        next: () => {
          this.saving.set(false);
          this.closeForm();
          this.refresh();
        },
        error: (err) => {
          this.saving.set(false);
          this.formError.set(err.message || 'Not güncellenemedi');
        },
      });
    } else {
      const user = this.currentUser();
      const payload: CreateHandoverNotePayload = {
        unitId: user?.unitId || '',
        title: this.formTitle.trim(),
        content: this.formContent.trim(),
        priority: this.formPriority,
      };
      if (this.formShiftType) payload.shiftType = this.formShiftType;
      if (this.formDeviceId) payload.deviceId = this.formDeviceId;

      if (!payload.unitId) {
        this.formError.set('Birim bilgisi bulunamadı');
        this.saving.set(false);
        return;
      }

      this.handoverNotesService.createNote(payload).subscribe({
        next: () => {
          this.saving.set(false);
          this.closeForm();
          this.refresh();
        },
        error: (err) => {
          this.saving.set(false);
          this.formError.set(err.message || 'Not oluşturulamadı');
        },
      });
    }
  }

  protected formatDate(dateStr: string): string {
    const d = new Date(dateStr);
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  protected getShiftLabel(type: string): string {
    const map: Record<string, string> = { day: 'Gündüz', evening: 'Akşam', night: 'Gece' };
    return map[type] || type;
  }
}
