import { Component, inject, signal, computed, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth.service';
import { AttendanceService, MonthlyStats } from '../../services/attendance.service';
import { ApiService } from '../../core/api/api.service';

interface ProfileUnit {
  id: string;
  name: string;
  code?: string;
  type?: string;
  organizationId?: string;
  _count?: { devices?: number; personnel?: number };
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {
  private authService = inject(AuthService);
  private attendanceService = inject(AttendanceService);
  private api = inject(ApiService);

  protected currentUser = this.authService.user;
  protected loading = signal(true);
  protected stats = signal<MonthlyStats>({ totalDays: 0, totalHours: 0, avgHoursPerDay: 0, onTimeRate: 0 });
  protected units = signal<ProfileUnit[]>([]);
  protected orgLoading = signal(true);

  /** Real unit list from the backend (/units) — drives unit-name + scope + org tree. */
  protected readonly unitName = computed(() => {
    const uid = this.currentUser()?.unitId;
    if (!uid) return null;
    return this.units().find(u => u?.id === uid)?.name ?? null;
  });

  /** Data-driven scope classification. Only field_supervisor is unit-confined. */
  protected readonly scopeLabel = computed(() => {
    const user = this.currentUser();
    if (!user) return '';
    const unit = this.unitName();
    if (user.role === 'field_supervisor') {
      return unit ? `Saha sorumlusu — yetki kapsamı yalnızca: ${unit}` : 'Saha sorumlusu — yetki kapsamı: atanmış birim';
    }
    return 'Kurum geneli (kendi organizasyonu çapında)';
  });

  /** Grouped org tree fed purely by the real /units response. */
  protected readonly orgTree = computed(() => {
    const list = this.units();
    const byOrg = new Map<string, ProfileUnit[]>();
    for (const u of list) {
      const key = u?.organizationId || 'other';
      if (!byOrg.has(key)) byOrg.set(key, []);
      byOrg.get(key)!.push(u);
    }
    return [...byOrg.entries()].map(([orgId, units]) => ({
      orgId,
      orgName: orgId === this.currentUser()?.organizationId ? (this.currentUser()?.organization?.name ?? 'Organizasyon') : 'Organizasyon',
      units,
    }));
  });

  ngOnInit() {
    const now = new Date();
    this.attendanceService.getStats(now.getMonth() + 1, now.getFullYear())
      .subscribe({
        next: (s) => { this.stats.set(s); this.loading.set(false); },
        error: () => this.loading.set(false),
      });

    // Read-only: fetch the real unit tree to power the scope + org display.
    this.api.get<ProfileUnit[]>('/units', { silent: true }).subscribe({
      next: (units) => { this.units.set(Array.isArray(units) ? units : []); this.orgLoading.set(false); },
      error: () => { this.orgLoading.set(false); },
    });
  }

  protected initials(): string {
    const name = this.currentUser()?.name || '?';
    return name.split(' ').map((s: string) => s[0]).join('').slice(0, 2).toUpperCase();
  }

  protected roleLabel(): string {
    const map: Record<string, string> = {
      system_admin: 'Sistem Yöneticisi', hospital_admin: 'Hastane Yöneticisi', imaging_director: 'Görüntüleme Hiz. Müdürü',
      supervisor: 'Süpervizör', medical_engineer: 'Medikal Mühendis', senior_technician: 'Sorumlu Tekniker',
      technician: 'Tekniker', assistant_technician: 'Yardımcı Tekniker', secretary: 'Sekreter', guest: 'Misafir',
      project_manager: 'Proje Yöneticisi', chief_technician: 'Baş Tekniker', hr: 'İK (İnsan Kaynakları)',
      field_supervisor: 'Saha Sorumlusu',
    };
    return map[this.currentUser()?.role || ''] || this.currentUser()?.role || '';
  }
}
