import { Component, inject, input, output, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api/api.service';
import { ScheduleService } from '../../services/schedule.service';
import { NotificationService } from '../../services/notification.service';
import type { ShiftAssignment } from '../../domain/models';
import { firstValueFrom } from 'rxjs';
import { translateAssignmentErrorPayload, shiftsMatch, shiftNameTR, formatDateTR, deviceBookedMessageFor, type AssignmentErrorPayload } from '../../core/utils/assignment-errors';

interface PersonnelOption {
  id: string;
  name: string;
  unitId: string;
  role: string;
  skills: string[];
  isActive: boolean;
  seniority?: number;
  nightShiftEligible?: boolean;
  unit?: { id: string; code?: string; type?: string; name?: string };
}

@Component({
  selector: 'app-assignment-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './assignment-dialog.component.html',
  styleUrl: './assignment-dialog.component.scss',
})
export class AssignmentDialogComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly scheduleApi = inject(ScheduleService);
  private readonly notification = inject(NotificationService);

  readonly scheduleId = input<string>('');
  readonly assignmentId = input<string>('');
  readonly existingPersonnelId = input<string>('');
  readonly existingPersonnelName = input<string>('');
  readonly deviceId = input.required<string>();
  readonly deviceCode = input.required<string>();
  readonly deviceName = input<string>('');
  readonly unitLabel = input<string>('');
  readonly existingAssignments = input<ShiftAssignment[]>([]);
  readonly date = input.required<string>();
  readonly shiftType = input.required<string>();
  readonly personnelType = input<string | null | undefined>(null);
  readonly startTime = input<string | undefined>('');
  readonly endTime = input<string | undefined>('');
  readonly unitType = input<string>('');
  readonly month = input<number>(0);
  readonly year = input<number>(0);

  readonly closeDialog = output<void>();
  readonly assignmentSaved = output<void>();

  readonly personnelList = signal<PersonnelOption[]>([]);
  readonly selectedId = signal<string>('');
  readonly search = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string>('');

  readonly filteredPersonnel = computed(() => {
    const q = this.search().toLowerCase();
    return this.personnelList().filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.skills?.some(s => s.toLowerCase().includes(q))
    );
  });

  readonly isNightShift = computed(() => {
    const s = this.shiftType().toLowerCase();
    return s === 'gece' || s === 'night';
  });

  readonly shiftLabel = computed(() => {
    const map: Record<string, string> = { sabah: 'Sabah 08-16', morning: 'Sabah 08-16', ikindi: 'İkindi 16-00', gece: 'Gece 00-08', gunduz: 'Gündüz 08-20', day: 'Gündüz', night: 'Gece', evening: 'İkindi' };
    return map[this.shiftType().toLowerCase()] || this.shiftType();
  });

  readonly personnelTypeLabel = computed(() => {
    const pt = this.personnelType();
    if (!pt) return '';
    const labels: Record<string, string> = {
      'assistant_technician': 'Yardımcı Tekniker',
      'technician': 'Tekniker',
      'senior_technician': 'Sorumlu Tekniker',
      'supervisor': 'Süpervizör',
      'medical_engineer': 'Medikal Mühendis',
      'medical_physicist': 'Sağlık Fizikçisi',
      'medical_physicist_2': 'Sağlık Fizikçisi',
      'medical_physicist_3': 'Sağlık Fizikçisi',
      'planning': 'Planlama',
    };
    return labels[pt] || pt;
  });

  readonly formattedDate = computed(() => {
    const d = new Date(this.date() + 'T00:00:00');
    if (isNaN(d.getTime())) return this.date();
    const months = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    const days = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
    return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()} ${days[d.getDay()]}`;
  });

  readonly slotWarnings = computed(() => {
    const warnings: Array<{ severity: 'error' | 'warning'; message: string }> = [];
    const pid = this.selectedId();
    if (!pid) return warnings;
    const date = this.date();
    const s = this.shiftType();
    const list = this.existingAssignments().filter(a => a.id !== this.assignmentId());
    const today = formatDateTR(date);

    for (const a of list) {
      if (a.personnelId !== pid || a.date !== date) continue;
      const name = a.personnelName || 'Bu personel';
      if (shiftsMatch(a.shiftType, s)) {
        // Aynı gün + aynı vardiya: ikinci slot da dahil engellenir (Kural A/B)
        warnings.push({ severity: 'error', message: `${name} ${today} tarihinde zaten ${shiftNameTR(a.shiftType)} vardiyasına atanmıştır.` });
      } else {
        warnings.push({ severity: 'error', message: `${name} ${today} tarihinde başka bir vardiyaya (${shiftNameTR(a.shiftType)}) atanmıştır.` });
      }
    }

    const pt = this.personnelType();
    const person = this.personnelList().find(p => p.id === pid);
    const bookedMsg = deviceBookedMessageFor(list, this.deviceId(), pid, date, s, pt || person?.role);
    if (bookedMsg) {
      warnings.push({ severity: 'error', message: bookedMsg });
    }
    if (person && pt && pt !== person.role) {
      const family = (r: string) => (r === 'technician' || r === 'assistant_technician') ? 'tech' : r;
      if (family(pt) !== family(person.role)) {
        warnings.push({ severity: 'warning', message: `Seçilen personel ${this.personnelTypeLabel()} pozisyonu için önerilmez (${this.roleLabel(person.role)}).` });
      }
    }

    if (!this.isNightShift() && !this.isNightShiftType(s)) {
      const prevDate = new Date(date + 'T00:00:00');
      prevDate.setDate(prevDate.getDate() - 1);
      const prevStr = prevDate.toISOString().split('T')[0];
      const prevNight = list.find(a => a.personnelId === pid && a.date === prevStr && (this.isNightShiftType(a.shiftType) || (a.startTime >= '20')));
      if (prevNight) {
        warnings.push({ severity: 'error', message: `${prevNight.personnelName || 'Personel'}: önceki gece vardiyasının ertesinde ${shiftNameTR(s)} atanıyor — dinlenme kuralı ihlali` });
      }
    }
    return warnings;
  });

  readonly blockerCount = computed(() => this.slotWarnings().filter(w => w.severity === 'error').length);

  private isNightShiftType(s: string): boolean {
    const t = s.toLowerCase();
    return t === 'gece' || t === 'night' || t.includes('gece') || t.includes('night');
  }

  private keyHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') this.close();
    if (e.key === 'Enter' && this.selectedId() && !this.saving() && this.blockerCount() === 0) this.save();
  };

  ngOnInit(): void {
    document.addEventListener('keydown', this.keyHandler);
    this.loadPersonnel();
  }

  ngOnDestroy(): void {
    document.removeEventListener('keydown', this.keyHandler);
  }

  private async loadPersonnel(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const params: Record<string, string> = { isActive: 'true' };
      const ut = this.unitType();
      if (ut) {
        params['unitId'] = ut;
      }
      const res = await firstValueFrom(
        this.api.get<PersonnelOption[]>('/personnel', { params })
      );
      this.personnelList.set(this.filterByUnit(res || [], ut));
      if (this.assignmentId() && this.existingPersonnelId()) {
        const exists = this.personnelList().some(p => p.id === this.existingPersonnelId());
        if (exists) this.selectedId.set(this.existingPersonnelId());
      }
    } catch (e: unknown) {
      this.error.set(this.errorMessage(e) || 'Personeller yüklenemedi');
    } finally {
      this.loading.set(false);
    }
  }

  private filterByUnit(list: PersonnelOption[], unitType: string): PersonnelOption[] {
    if (!unitType) return list;
    const ut = unitType.toLowerCase();
    return list.filter(p => {
      const u = p.unit;
      if (!u) return false;
      return u.type === ut
        || (u.code && u.code.toLowerCase() === ut)
        || u.id === unitType;
    });
  }

  private normalizeShift(s: string): string {
    const map: Record<string, string> = { gunduz: 'day', gece: 'night', sabah: 'morning', ikindi: 'evening', aksam: 'evening' };
    return map[s.toLowerCase()] || s;
  }

  async save(): Promise<void> {
    const pid = this.selectedId();
    if (!pid) return;
    this.saving.set(true);
    try {
      const st = this.shiftType();
      const isNight = st === 'gece' || st === 'night';
      const assignment = {
        personnelId: pid,
        deviceId: this.deviceId(),
        date: this.date(),
        shiftType: this.normalizeShift(st),
        personnelType: this.personnelType() || undefined,
        startTime: this.startTime() || (isNight ? '20:00' : '08:00'),
        endTime: this.endTime() || (isNight ? '08:00' : '20:00'),
      };

      const sid = this.scheduleId();
      const aid = this.assignmentId();
      if (aid && sid) {
        await firstValueFrom(
          this.scheduleApi.updateAssignment(sid, aid, { ...assignment }, 'Düzenleme')
        );
      } else if (sid) {
        await firstValueFrom(
          this.scheduleApi.assignPersonnel(sid, { ...assignment }, 'Manuel atama')
        );
      } else {
        const ut = this.unitType();
        const m = this.month();
        const y = this.year();
        if (!ut || !m || !y) {
          this.error.set('Birim bilgisi eksik');
          return;
        }
        await firstValueFrom(
          this.scheduleApi.directAssign(ut, m, y, assignment)
        );
      }
      this.notification.success('Atama Başarılı', 'Vardiya ataması kaydedildi.');
      this.assignmentSaved.emit();
      this.closeDialog.emit();
    } catch (e: unknown) {
      const translated = translateAssignmentErrorPayload(e as AssignmentErrorPayload);
      this.error.set(translated?.message || this.errorMessage(e) || 'Vardiya ataması yapılamadı.');
    } finally {
      this.saving.set(false);
    }
  }

  close(): void {
    this.closeDialog.emit();
  }

  /** Reads a message from either an `ApiError`-style object or a raw `HttpErrorResponse`. */
  private errorMessage(err: unknown): string {
    const e = err as { message?: unknown; error?: { message?: unknown } } | null;
    if (typeof e?.message === 'string' && e.message) return e.message;
    if (typeof e?.error?.message === 'string') return e.error.message;
    return '';
  }

  getColor(name: string): string {
    const colors = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
  }

  protected roleLabel(role: string): string {
    const labels: Record<string, string> = { technician: 'Tekniker', assistant_technician: 'Yardımcı Tekniker', senior_technician: 'Sorumlu Tekniker', supervisor: 'Süpervizör', medical_engineer: 'Medikal Mühendis' };
    return labels[role] || role;
  }
}
