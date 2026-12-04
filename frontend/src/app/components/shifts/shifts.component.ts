import { Component, OnInit, OnDestroy, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { ToastModule } from 'primeng/toast';
import { CardModule } from 'primeng/card';
import { MessageService } from 'primeng/api';
import { ShiftService } from '../../services/shift.service';
import { Shift } from '../../domain/models';
import { AuthService } from '../../services/auth.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

@Component({
  selector: 'app-shifts',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    TableModule,
    ButtonModule,
    DialogModule,
    InputTextModule,
    SelectModule,
    ToastModule,
    CardModule
  ],
  providers: [MessageService],
  templateUrl: './shifts.component.html',
  styleUrl: './shifts.component.scss',
})
export class ShiftsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  shifts = signal<Shift[]>([]);
  visible = false;
  editMode = false;
  editId = '';
  
  formData = {
    name: '',
    type: 'day' as 'day' | 'night' | 'evening',
    startTime: '09:00',
    endTime: '17:00'
  };

  shiftTypes = [
    { label: 'Gündüz', value: 'day' },
    { label: 'Gece', value: 'night' },
    { label: 'Akşam', value: 'evening' }
  ];

  constructor(
    private shiftService: ShiftService,
    private authService: AuthService,
    private messageService: MessageService
  ) {}

  ngOnInit(): void {
    this.loadShifts();
  }

  isAdmin(): boolean {
    return this.authService.isAdmin();
  }

  loadShifts(): void {
    this.shiftService.getAll().pipe(takeUntil(this.destroy$)).subscribe({
      next: (data) => this.shifts.set(data),
      error: () => this.messageService.add({ severity: 'error', summary: 'Hata', detail: 'Vardiyalar yüklenemedi' })
    });
  }

  getShiftTypeName(type: string): string {
    const found = this.shiftTypes.find(t => t.value === type);
    return found?.label || type;
  }

  showDialog(): void {
    this.editMode = false;
    this.formData = { name: '', type: 'day', startTime: '09:00', endTime: '17:00' };
    this.visible = true;
  }

  editShift(shift: Shift): void {
    this.editMode = true;
    this.editId = shift.id;
    this.formData = {
      name: shift.name,
      type: shift.type,
      startTime: shift.startTime,
      endTime: shift.endTime
    };
    this.visible = true;
  }

  saveShift(): void {
    if (!this.formData.name || !this.formData.startTime || !this.formData.endTime) {
      this.messageService.add({ severity: 'warn', summary: 'Uyarı', detail: 'Tüm alanları doldurun' });
      return;
    }

    if (this.editMode) {
      this.shiftService.update(this.editId, this.formData).pipe(takeUntil(this.destroy$)).subscribe({
        next: () => {
          this.messageService.add({ severity: 'success', summary: 'Başarılı', detail: 'Vardiya güncellendi' });
          this.visible = false;
          this.loadShifts();
        },
        error: () => this.messageService.add({ severity: 'error', summary: 'Hata', detail: 'Güncelleme başarısız' })
      });
    } else {
      this.shiftService.create(this.formData).pipe(takeUntil(this.destroy$)).subscribe({
        next: () => {
          this.messageService.add({ severity: 'success', summary: 'Başarılı', detail: 'Vardiya eklendi' });
          this.visible = false;
          this.loadShifts();
        },
        error: () => this.messageService.add({ severity: 'error', summary: 'Hata', detail: 'Ekleme başarısız' })
      });
    }
  }

  deleteShift(shift: Shift): void {
    this.shiftService.delete(shift.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: 'Başarılı', detail: 'Vardiya silindi' });
        this.loadShifts();
      },
      error: () => this.messageService.add({ severity: 'error', summary: 'Hata', detail: 'Silme başarısız' })
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}