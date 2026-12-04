import { Component, inject, input, output, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api/api.service';
import { AuthService } from '../../services/auth.service';
import { ScheduleService } from '../../services/schedule.service';
import { NotificationService } from '../../services/notification.service';
import { firstValueFrom } from 'rxjs';
import type { PersonShiftTemplate, PersonShiftAssignment } from '../../domain/models';
import { ShiftTypeEnum, type UnitType } from '../../domain/enums';
import { hasMinRole } from '../../shared/utils/role-hierarchy';

interface PersonnelOption {
  id: string;
  name: string;
  unitId: string;
  role: string;
  groupId?: string | null;
  isActive: boolean;
  nightShiftEligible?: boolean;
  seniority?: number;
  offDays?: number[] | null;
  unit?: { id: string; code?: string; type?: string; name?: string };
}

interface AssignmentViolation {
  rule: string;
  severity: 'INFO' | 'WARNING' | 'BLOCKING';
  message: string;
  details?: {
    currentShift?: { date: string; shiftType: string; startTime: string; endTime: string };
    newShift?: { date: string; shiftType: string; startTime: string; endTime: string };
    restHours?: number;
    minRestHours?: number;
    dayOfWeek?: string;
    personnelName?: string;
  };
  isOverrideAllowed: boolean;
}

@Component({
  selector: 'app-person-assignment-dialog',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './person-assignment-dialog.component.html',
  styleUrl: './person-assignment-dialog.component.scss',
})
export class PersonAssignmentDialogComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly authService = inject(AuthService);
  private readonly scheduleApi = inject(ScheduleService);
  private readonly notification = inject(NotificationService);

  readonly scheduleId = input<string>('');
  readonly unitId = input.required<string>();
  readonly unitLabel = input<string>('');
  readonly unitType = input<string>('');
  readonly group = input.required<{ id: string; code: string; name: string }>();
  readonly template = input.required<PersonShiftTemplate>();
  readonly date = input.required<string>();
  readonly existingAssignments = input<PersonShiftAssignment[]>([]);
  readonly existingAssignmentId = input<string>('');
  readonly existingPersonnelId = input<string>('');

  readonly closeDialog = output<void>();
  readonly assignmentSaved = output<void>();

  readonly personnelList = signal<PersonnelOption[]>([]);
  readonly selectedId = signal<string>('');
  readonly search = signal('');
  readonly reason = signal('');
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal<string>('');

  readonly backendViolations = signal<AssignmentViolation[]>([]);
  readonly showOverrideConfirm = signal(false);
  readonly overrideReason = signal('');
  readonly overrideConfirmed = signal(false);

  readonly canOverride = computed(() => {
    const user = this.authService.user();
    if (!user) return false;
    return hasMinRole(user.role, 'supervisor');
  });

  readonly hasBlockingViolation = computed(() =>
    this.backendViolations().some(v => v.severity === 'BLOCKING')
  );

  readonly filteredPersonnel = computed(() => {
    const q = this.search().toLowerCase();
    const gid = this.group().id;
    return this.personnelList().filter(p => {
      const matchesGroup = p.groupId === gid;
      if (!matchesGroup) return false;
      return p.name.toLowerCase().includes(q);
    });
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
    const st = this.template().shiftType;
    const list = this.existingAssignments().filter(a => a.id !== this.existingAssignmentId());
    const hasReason = !!this.reason().trim();
    const NON_WORKING = new Set(['off', 'leave', 'sick', 'training', 'backup']);

    const sameSlot = list.find(a => a.personnelId === pid && a.date === date && a.shiftType === st);
    if (sameSlot) {
      warnings.push({ severity: 'error', message: `Bu personel ${this.formattedDate()} tarihinde zaten ${this.shiftTypeLabel(st)} nöbetine atanmıştır.` });
    }

    const sameDayWorking = list.find(a =>
      a.personnelId === pid && a.date === date &&
      a.shiftType !== st && !NON_WORKING.has(a.shiftType) &&
      a.personnelGroupId === this.group().id
    );
    if (sameDayWorking) {
      warnings.push({ severity: 'warning', message: `Bu personel ${this.formattedDate()} tarihinde başka bir nöbete (${this.shiftTypeLabel(sameDayWorking.shiftType)}) atanmıştır.` });
    }

    const overlap = list.find(a =>
      a.personnelId === pid && a.date === date &&
      !NON_WORKING.has(a.shiftType) &&
      this.timesOverlap(a.startTime, a.endTime, this.template().startTime, this.template().endTime)
    );
    if (overlap && !sameDayWorking) {
      warnings.push({ severity: 'warning', message: `Bu personel ${this.formattedDate()} tarihinde ${overlap.startTime}-${overlap.endTime} saatlerinde başka bir nöbete atanmıştır (saat çakışması).` });
    }

    const person = this.personnelList().find(p => p.id === pid);
    if (person && person.groupId && person.groupId !== this.group().id) {
      warnings.push({ severity: 'error', message: `Personel seçilen gruba bağlı değildir.` });
    }
    if (person && person.offDays && Array.isArray(person.offDays)) {
      const dayNum = new Date(date).getDay();
      if (person.offDays.includes(dayNum)) {
        const sev: 'error' | 'warning' = hasReason ? 'warning' : 'error';
        warnings.push({ severity: sev, message: `Personelin ${this.formattedDate()} tarihinde (gün ${dayNum}) izin günü bulunmaktadır.` });
      }
    }
    return warnings;
  });

  readonly blockerCount = computed(() => this.slotWarnings().filter(w => w.severity === 'error').length);

  private timesOverlap(startA: string, endA: string, startB: string, endB: string): boolean {
    const toMin = (t: string): number => {
      const [h, m] = (t || '00:00').split(':').map(Number);
      return (h || 0) * 60 + (m || 0);
    };
    const norm = (s: string, e: string) => {
      let sMin = toMin(s);
      let eMin = toMin(e);
      if (eMin <= sMin) eMin += 1440;
      return { sMin, eMin };
    };
    const a = norm(startA, endA);
    const b = norm(startB, endB);
    if (b.sMin < a.sMin) {
      b.sMin += 1440;
      b.eMin += 1440;
    }
    return a.sMin < b.eMin && b.sMin < a.eMin;
  }

  nightEligible(p: PersonnelOption): boolean {
    const st = this.template().shiftType;
    if (st !== ShiftTypeEnum.NIGHT && st !== ShiftTypeEnum.EVENING) return true;
    return p.nightShiftEligible !== false;
  }

  private keyHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') this.close();
    if (e.key === 'Enter' && !e.shiftKey) this.handleEnter();
  };

  ngOnInit(): void {
    document.addEventListener('keydown', this.keyHandler);
    this.loadPersonnel();
  }

  ngOnDestroy(): void {
    document.removeEventListener('keydown', this.keyHandler);
  }

  handleEnter(): void {
    if (this.showOverrideConfirm()) {
      if (this.canOverride() && !this.hasBlockingViolation() && this.overrideConfirmed() && this.overrideReason().trim()) {
        this.confirmOverride();
      }
    } else if (this.selectedId() && !this.saving() && this.blockerCount() === 0) {
      this.save();
    }
  }

  private async loadPersonnel(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const params: Record<string, string> = { isActive: 'true' };
      const ut = this.unitType();
      if (ut) params['unitId'] = ut;
      const res = await firstValueFrom(
        this.api.get<PersonnelOption[]>('/personnel', { params })
      );
      this.personnelList.set(this.filterByUnit(res || [], ut));
      if (this.existingAssignmentId() && this.existingPersonnelId()) {
        const exists = this.personnelList().some(p => p.id === this.existingPersonnelId());
        if (exists) this.selectedId.set(this.existingPersonnelId());
      }
    } catch (e: unknown) {
      this.error.set(this.parseAssignmentError(e).message || 'Personeller yüklenemedi');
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
      return u.type === ut || (u.code && u.code.toLowerCase() === ut) || u.id === unitType;
    });
  }

  private buildPayload(person: PersonnelOption | undefined) {
    const t = this.template();
    return {
      personnelId: this.selectedId(),
      personnelGroupId: this.group().id,
      shiftTemplateId: t.id,
      unitId: this.unitId(),
      date: this.date(),
      shiftType: t.shiftType as 'day' | 'evening' | 'night' | 'morning',
      startTime: t.startTime,
      endTime: t.endTime,
      personnelType: person?.role || undefined,
    };
  }

  private async ensureSchedule(): Promise<string> {
    let sid = this.scheduleId();
    if (sid) return sid;
    const d = new Date(this.date() + 'T00:00:00');
    const month = d.getMonth() + 1;
    const year = d.getFullYear();
    const res = await firstValueFrom(
      this.scheduleApi.publishUnitSchedule(this.unitType() as UnitType, month, year)
    );
    if (res?.schedule?.id) sid = res.schedule.id;
    else if (res?.id) sid = res.id;
    return sid;
  }

  async save(): Promise<void> {
    const pid = this.selectedId();
    if (!pid) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const person = this.personnelList().find(p => p.id === pid);
      const payload = this.buildPayload(person);
      const sid = await this.ensureSchedule();

      await firstValueFrom(this.scheduleApi.assignPersonShift(sid, payload, this.reason() || 'Manuel nöbet ataması'));
      this.notification.success('Nöbet Atandı', `${person?.name || 'Personel'} ${this.formattedDate()} tarihine atandı.`);
      this.assignmentSaved.emit();
      this.closeDialog.emit();
    } catch (e: unknown) {
      const { message, violations } = this.parseAssignmentError(e);
      if (violations.length > 0) {
        this.backendViolations.set(violations);
        this.showOverrideConfirm.set(true);
      } else {
        this.error.set(message || 'Nöbet ataması yapılamadı.');
      }
    } finally {
      this.saving.set(false);
    }
  }

  cancelOverride(): void {
    this.showOverrideConfirm.set(false);
    this.backendViolations.set([]);
    this.overrideReason.set('');
    this.overrideConfirmed.set(false);
  }

  async confirmOverride(): Promise<void> {
    if (!this.overrideReason().trim() || !this.overrideConfirmed()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      const person = this.personnelList().find(p => p.id === this.selectedId());
      const payload = this.buildPayload(person);
      const sid = await this.ensureSchedule();
      const violatedRules = this.backendViolations()
        .filter(v => v.severity !== 'BLOCKING')
        .map(v => v.rule);

      await firstValueFrom(
        this.scheduleApi.overridePersonShift(sid, payload, this.overrideReason(), violatedRules)
      );
      this.notification.success('İstisna İle Atandı', `${person?.name || 'Personel'} yetkili istisna ile ${this.formattedDate()} tarihine atandı.`);
      this.assignmentSaved.emit();
      this.closeDialog.emit();
    } catch (e: unknown) {
      const { message, violations } = this.parseAssignmentError(e);
      if (violations.length > 0) {
        this.backendViolations.set(violations);
        this.showOverrideConfirm.set(true);
        return;
      }
      this.error.set(message || 'İstisna ataması yapılamadı.');
    } finally {
      this.saving.set(false);
    }
  }

  close(): void {
    this.closeDialog.emit();
  }

  /** Normalizes the various error envelopes (ApiError, HttpErrorResponse, raw Error) without `any`. */
  private parseAssignmentError(err: unknown): { message?: string; violations: AssignmentViolation[] } {
    const e = err as { error?: unknown; message?: string; violations?: unknown } | null;
    const body = e?.error && typeof e.error === 'object' ? (e.error as Record<string, unknown>) : null;
    const bodyViolations = Array.isArray(body?.['violations']) ? body['violations'] : undefined;
    const rawViolations = bodyViolations ?? e?.violations;
    const violations = Array.isArray(rawViolations)
      ? rawViolations.filter((v): v is AssignmentViolation => this.isViolation(v))
      : [];
    const bodyMessage = typeof body?.['message'] === 'string' ? body['message'] : undefined;
    return { message: e?.message || bodyMessage, violations };
  }

  private isViolation(value: unknown): value is AssignmentViolation {
    if (!value || typeof value !== 'object') return false;
    const v = value as { rule?: unknown; message?: unknown; severity?: unknown };
    return typeof v.rule === 'string' && typeof v.message === 'string' && typeof v.severity === 'string';
  }

  getColor(name: string): string {
    const colors = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return colors[Math.abs(hash) % colors.length];
  }

  protected roleLabel(role: string): string {
    const labels: Record<string, string> = {
      technician: 'Tekniker',
      assistant_technician: 'Yardımcı Tekniker',
      senior_technician: 'Sorumlu Tekniker',
      head_technician: 'Baş Tekniker',
      supervisor: 'Süpervizör',
      field_supervisor: 'Saha Sorumlusu',
      medical_engineer: 'Medikal Mühendis',
      medical_physicist: 'Sağlık Fizikçisi',
      medical_physicist_2: 'Sağlık Fizikçisi 2',
      medical_physicist_3: 'Sağlık Fizikçisi 3',
      pharmacist: 'Farmasist',
      planning: 'Planlama',
    };
    return labels[role] || role;
  }

  protected shiftTypeLabel(t: string): string {
    const map: Record<string, string> = { day: 'Gündüz', evening: 'Akşam', night: 'Gece', morning: 'Sabah' };
    return map[t] || t;
  }

  protected formatDateShort(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    if (isNaN(d.getTime())) return dateStr;
    return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;
  }
}
