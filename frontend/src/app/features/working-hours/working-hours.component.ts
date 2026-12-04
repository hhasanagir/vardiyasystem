import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ScheduleService, type WorkingHoursResponse } from '../../services/schedule.service';

interface PersonnelHours {
  personnelId: string;
  employeeNo: string;
  personnelName: string;
  role: string;
  unitId: string;
  unitName: string;
  maxWeeklyHours: number;
  standardMonthlyHours: number;
  normalHours: number;
  overtimeHours: number;
  leaveHours: number;
  trainingHours: number;
  totalHours: number;
  shifts: { day: number; evening: number; night: number; morning: number; off: number; leave: number; sick: number; training: number };
}

interface UnitSummary {
  unitId: string;
  unitName: string;
  unitType: string;
  personnelCount: number;
  totalNormalHours: number;
  totalOvertimeHours: number;
  totalLeaveHours: number;
}

type SortKey = 'personnelName' | 'role' | 'day' | 'evening' | 'night' | 'morning' | 'off' | 'sick' | 'normalHours' | 'overtimeHours' | 'leaveHours' | 'totalHours' | 'workload';
type SortDir = 'asc' | 'desc';

@Component({
  selector: 'app-working-hours',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './working-hours.component.html',
  styleUrl: './working-hours.component.scss',
})
export class WorkingHoursComponent implements OnInit {
  protected readonly Math = Math;
  private readonly scheduleApi = inject(ScheduleService);

  readonly loading = signal(false);
  readonly data = signal<WorkingHoursResponse | null>(null);
  readonly selectedMonth = signal(new Date().getMonth() + 1);
  readonly selectedYear = signal(new Date().getFullYear());
  readonly selectedUnit = signal('');

  readonly sortKey = signal<SortKey>('normalHours');
  readonly sortDir = signal<SortDir>('desc');

  readonly months = [
    { value: 1, label: 'Ocak' }, { value: 2, label: 'Şubat' }, { value: 3, label: 'Mart' },
    { value: 4, label: 'Nisan' }, { value: 5, label: 'Mayıs' }, { value: 6, label: 'Haziran' },
    { value: 7, label: 'Temmuz' }, { value: 8, label: 'Ağustos' }, { value: 9, label: 'Eylül' },
    { value: 10, label: 'Ekim' }, { value: 11, label: 'Kasım' }, { value: 12, label: 'Aralık' },
  ];
  readonly years = [2025, 2026, 2027];

  readonly allUnits = computed(() => this.data()?.units || []);

  readonly filteredUnits = computed(() => {
    const units = this.data()?.units || [];
    const u = this.selectedUnit();
    return u ? units.filter((x: UnitSummary) => x.unitId === u) : units;
  });

  readonly personnelData = computed(() => this.data()?.personnel || []);

  readonly totalNormalHours = computed(() =>
    this.filteredUnits().reduce((s: number, u: UnitSummary) => s + u.totalNormalHours, 0).toFixed(1)
  );
  readonly totalOvertimeHours = computed(() =>
    this.filteredUnits().reduce((s: number, u: UnitSummary) => s + u.totalOvertimeHours, 0).toFixed(1)
  );
  readonly totalLeaveHours = computed(() =>
    this.filteredUnits().reduce((s: number, u: UnitSummary) => s + u.totalLeaveHours, 0).toFixed(1)
  );

  ngOnInit() { this.loadData(); }

  onFilterChange(value: string | number, type: 'month' | 'year' | 'unit'): void {
    if (type === 'month') this.selectedMonth.set(Number(value));
    else if (type === 'year') this.selectedYear.set(Number(value));
    else this.selectedUnit.set(String(value));
    this.loadData();
  }

  async loadData(): Promise<void> {
    this.loading.set(true);
    const result = await firstValueFrom(this.scheduleApi.getWorkingHours({
      month: this.selectedMonth(), year: this.selectedYear(),
      unitType: this.selectedUnit() || undefined,
    }));
    this.data.set(result);
    this.loading.set(false);
  }

  toggleSort(key: SortKey): void {
    if (this.sortKey() === key) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(key);
      this.sortDir.set('desc');
    }
  }

  getSortedPersonnel(unitId: string): PersonnelHours[] {
    const list = this.personnelData().filter((p: PersonnelHours) => p.unitId === unitId);
    const key = this.sortKey();
    const dir = this.sortDir() === 'asc' ? 1 : -1;

    return [...list].sort((a: PersonnelHours, b: PersonnelHours) => {
      let va: number | string;
      let vb: number | string;
      switch (key) {
        case 'personnelName': va = a.personnelName; vb = b.personnelName; return dir * va.localeCompare(vb, 'tr');
        case 'role': va = a.role; vb = b.role; return dir * va.localeCompare(vb, 'tr');
        case 'day': va = a.shifts.day; vb = b.shifts.day; break;
        case 'evening': va = a.shifts.evening; vb = b.shifts.evening; break;
        case 'night': va = a.shifts.night; vb = b.shifts.night; break;
        case 'morning': va = a.shifts.morning; vb = b.shifts.morning; break;
        case 'off': va = a.shifts.off + a.shifts.leave; vb = b.shifts.off + b.shifts.leave; break;
        case 'sick': va = a.shifts.sick; vb = b.shifts.sick; break;
        case 'normalHours': va = a.normalHours; vb = b.normalHours; break;
        case 'overtimeHours': va = a.overtimeHours; vb = b.overtimeHours; break;
        case 'leaveHours': va = a.leaveHours; vb = b.leaveHours; break;
        case 'totalHours': va = a.totalHours; vb = b.totalHours; break;
        case 'workload': va = this.workloadPercent(a); vb = this.workloadPercent(b); break;
        default: return 0;
      }
      return dir * ((va as number) - (vb as number));
    });
  }

  unitSum(unitId: string, field: keyof PersonnelHours['shifts']): number {
    return this.personnelData()
      .filter((p: PersonnelHours) => p.unitId === unitId)
      .reduce((s: number, p: PersonnelHours) => {
        if (field === 'off') return s + p.shifts.off + p.shifts.leave;
        return s + (p.shifts[field] || 0);
      }, 0);
  }

  getInitials(name: string): string {
    const parts = name.split(' ').filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return (parts[0] || '?').substring(0, 2).toUpperCase();
  }

  workloadPercent(p: PersonnelHours): number {
    if (!p.standardMonthlyHours) return 0;
    return Math.min(Math.round((p.normalHours / p.standardMonthlyHours) * 100), 999);
  }

  workloadClass(p: PersonnelHours): string {
    const pct = this.workloadPercent(p);
    if (pct > 100) return 'level-over';
    if (pct > 80) return 'level-warn';
    if (pct > 50) return 'level-ok';
    return 'level-low';
  }

  roleLabel(role: string): string {
    const labels: Record<string, string> = {
      technician: 'Tekniker', assistant_technician: 'Yardımcı Tekniker',
      senior_technician: 'Sorumlu Tekniker', supervisor: 'Süpervizör',
      medical_engineer: 'Medikal Mühendis', field_supervisor: 'Saha Sorumlusu',
      medical_physicist: 'Sağlık Fizikçisi', pharmacist: 'Eczacı', planning: 'Planlama',
    };
    return labels[role] || role;
  }

  unitTypeLabel(type: string): string {
    const labels: Record<string, string> = {
      onkoloji: 'Onkoloji', 'pet-ct': 'PET-CT', mri: 'MR',
      tomografi: 'BT', laboratuvar: 'Laboratuvar', ultrason: 'Ultrason', polyclinic: 'Poliklinik',
    };
    return labels[type] || type;
  }

  exportCSV(): void {
    const header = ['Bölüm,Personel,No,Görev,Gündüz,Akşam,Gece,Sabah,İzin,Raporlu,Çalışma (sa),Fazla (sa),İzin (sa),Toplam (sa),Yük (%)'];
    const rows: string[] = header;
    for (const u of this.filteredUnits()) {
      for (const p of this.getSortedPersonnel(u.unitId)) {
        const cols = [
          `"${p.unitName}"`, `"${p.personnelName}"`, p.employeeNo || '', `"${this.roleLabel(p.role)}"`,
          p.shifts.day, p.shifts.evening, p.shifts.night, p.shifts.morning,
          p.shifts.off + p.shifts.leave, p.shifts.sick,
          p.normalHours, p.overtimeHours, p.leaveHours, p.totalHours, this.workloadPercent(p) + '%',
        ];
        rows.push(cols.join(','));
      }
    }
    const csv = rows.join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `calisma_saatleri_${this.selectedMonth()}_${this.selectedYear()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  exportPDF(): void {
    window.print();
  }
}
