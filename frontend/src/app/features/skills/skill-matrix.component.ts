import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SkillService, SkillMatrixResponse, Skill } from '../../services/skill.service';

function getDaysUntilExpiry(expiresAt: string | null): number | null {
  if (!expiresAt) return null;
  const diff = new Date(expiresAt).getTime() - Date.now();
  return Math.ceil(diff / 86400000);
}

function getCellClass(ps: SkillMatrixResponse['assignments'][0] | undefined): string {
  if (!ps || !ps.isActive) return 'cell-none';
  if (!ps.expiresAt) return 'cell-valid';
  const days = getDaysUntilExpiry(ps.expiresAt);
  if (days === null) return 'cell-valid';
  if (days < 0) return 'cell-expired';
  if (days <= 14) return 'cell-expiring';
  return 'cell-valid';
}

function getCellLabel(ps: SkillMatrixResponse['assignments'][0] | undefined): string {
  if (!ps || !ps.isActive) return '—';
  if (!ps.expiresAt) return ps.certificationLevel;
  const days = getDaysUntilExpiry(ps.expiresAt);
  if (days === null) return ps.certificationLevel;
  if (days < 0) return 'Süresi doldu';
  if (days <= 14) return `${days}g kaldı`;
  return ps.certificationLevel;
}

@Component({
  selector: 'app-skill-matrix',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './skill-matrix.component.html',
  styleUrl: './skill-matrix.component.scss',
})
export class SkillMatrixComponent implements OnInit {
  private skillService = inject(SkillService);

  protected loading = signal(false);
  protected error = signal<string | null>(null);
  protected skills = signal<Skill[]>([]);
  protected personnel = signal<SkillMatrixResponse['personnel']>([]);
  protected assignments = signal<SkillMatrixResponse['assignments']>([]);

  protected dialogVisible = signal(false);
  protected dialogPersonnel = signal<SkillMatrixResponse['personnel'][0] | null>(null);
  protected dialogSkill = signal<Skill | null>(null);
  protected dialogAssignment = signal<SkillMatrixResponse['assignments'][0] | null>(null);
  protected editLevel = signal('certified');
  protected editExpiry = signal('');
  protected saveError = signal('');

  private matrixCache: SkillMatrixResponse | null = null;

  ngOnInit() {
    this.refresh();
  }

  protected refresh() {
    this.loading.set(true);
    this.error.set(null);
    this.skillService.getSkillMatrix().subscribe({
      next: (res) => {
        this.matrixCache = res;
        this.skills.set(res.skills);
        this.personnel.set(res.personnel);
        this.assignments.set(res.assignments);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.message || 'Matris yüklenemedi');
        this.loading.set(false);
      },
    });
  }

  protected getDaysUntilExpiry(expiresAt: string | null): number | null {
    return getDaysUntilExpiry(expiresAt);
  }

  protected getAssignment(personnelId: string, skillId: string) {
    return this.assignments().find(a => a.personnelId === personnelId && a.skillId === skillId);
  }

  protected getCellClass(personnelId: string, skillId: string) {
    const ps = this.getAssignment(personnelId, skillId);
    return getCellClass(ps);
  }

  protected getCellLabel(personnelId: string, skillId: string) {
    const ps = this.getAssignment(personnelId, skillId);
    return getCellLabel(ps);
  }

  protected getLevelLabel(level: string): string {
    const map: Record<string, string> = { trainee: 'Stajyer', certified: 'Sertifikalı', expert: 'Uzman', trainer: 'Eğitmen' };
    return map[level] || level;
  }

  protected isExpired(date: string): boolean {
    return new Date(date).getTime() < Date.now();
  }

  protected formatDate(date: string): string {
    return new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  protected openDialog(personnel: SkillMatrixResponse['personnel'][0], skill: Skill, assignment: SkillMatrixResponse['assignments'][0] | undefined) {
    this.dialogPersonnel.set(personnel);
    this.dialogSkill.set(skill);
    this.dialogAssignment.set(assignment || null);
    this.editLevel.set(assignment?.certificationLevel || 'certified');
    this.editExpiry.set(assignment?.expiresAt ? assignment.expiresAt.split('T')[0] : '');
    this.saveError.set('');
    this.dialogVisible.set(true);
  }

  protected closeDialog() {
    this.dialogVisible.set(false);
  }

  protected saveSkill() {
    const personnel = this.dialogPersonnel();
    const skill = this.dialogSkill();
    if (!personnel || !skill) return;

    this.saveError.set('');
    const payload = {
      skillId: skill.id,
      certificationLevel: this.editLevel(),
      expiresAt: this.editExpiry() ? new Date(this.editExpiry()).toISOString() : undefined,
    };

    const existing = this.dialogAssignment();
    const obs = existing
      ? this.skillService.updatePersonnelSkill(existing.id, payload)
      : this.skillService.assignSkill(personnel.id, payload);

    obs.subscribe({
      next: () => {
        this.closeDialog();
        this.refresh();
      },
      error: (err) => {
        this.saveError.set(err.message || 'Kaydedilemedi');
      },
    });
  }

  protected removeSkill() {
    const assignment = this.dialogAssignment();
    if (!assignment) return;
    this.skillService.removePersonnelSkill(assignment.id).subscribe({
      next: () => {
        this.closeDialog();
        this.refresh();
      },
      error: (err) => {
        this.saveError.set(err.message || 'Silinemedi');
      },
    });
  }
}
