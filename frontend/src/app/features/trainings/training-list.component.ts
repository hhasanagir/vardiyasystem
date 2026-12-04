import { Component, inject, OnInit, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { environment } from '../../environments';
import { TrainingService, Training, PersonnelTrainingItem, TrainingRiskSummary } from '../../services/training.service';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-training-list',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './training-list.component.html',
  styleUrl: './training-list.component.scss',
})
export class TrainingListComponent implements OnInit {
  private trainingService = inject(TrainingService);
  private toast = inject(ToastService);

  protected loading = signal(false);
  protected trainings = signal<Training[]>([]);
  protected riskSummary = signal<TrainingRiskSummary | null>(null);
  protected showAll = signal<Set<string>>(new Set());

  // Filters
  protected statusFilter = signal('');
  protected searchTerm = signal('');

  // Training dialog
  protected showAddTraining = false;
  protected editingTraining = signal<Training | null>(null);
  protected editTrainingName = '';
  protected editTrainingProvider = '';
  protected editTrainingCategory = 'general';
  protected editTrainingDescription = '';
  protected trainingSaveError = signal('');

  // Assign dialog
  protected assigningTraining = signal<Training | null>(null);
  protected assignPersonnelId = '';
  protected assignIssueDate = '';
  protected assignExpiryDate = '';
  protected assignDocumentUrl = '';
  protected assignSaveError = signal('');

  private searchTimeout: ReturnType<typeof setTimeout> | undefined;

  protected filteredTrainings = computed(() => {
    let list = this.trainings();
    const status = this.statusFilter();
    if (status) {
      list = list.filter(t => t.personnelTrainings.some(pt => pt.status === status));
    }
    const search = this.searchTerm().toLowerCase();
    if (search) {
      list = list.filter(t => t.name.toLowerCase().includes(search) || (t.provider && t.provider.toLowerCase().includes(search)));
    }
    return list;
  });

  protected totalAssignments = computed(() => {
    return this.trainings().reduce((sum, t) => sum + (t.personnelTrainings?.length || 0), 0);
  });

  ngOnInit() {
    this.load();
  }

  private load() {
    this.loading.set(true);
    this.trainingService.getAll().subscribe({
      next: (res) => { this.trainings.set(res); this.loading.set(false); },
      error: () => { this.loading.set(false); this.toast.error('Hata', 'Eğitimler yüklenemedi'); },
    });
    this.trainingService.getRiskSummary().subscribe({
      next: (res) => this.riskSummary.set(res),
    });
  }

  protected onSearch() {
    clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(() => this.load(), 300);
  }

  protected getStatusLabel(status: string): string {
    const map: Record<string, string> = { valid: 'Geçerli', expiring: 'Sona Eriyor', expired: 'Süresi Doldu' };
    return map[status] || status;
  }

  protected formatDate(date: string): string {
    return new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  protected getDaysLeft(date: string): string {
    const diff = Math.ceil((new Date(date).getTime() - Date.now()) / 86400000);
    if (diff < 0) return `${Math.abs(diff)} gün gecikmiş`;
    if (diff === 0) return 'Bugün son!';
    return `${diff} gün kaldı`;
  }

  protected toggleShowAll(id: string) {
    this.showAll.update(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }

  // Training CRUD
  protected openAddTraining() {
    this.editingTraining.set(null);
    this.editTrainingName = '';
    this.editTrainingProvider = '';
    this.editTrainingCategory = 'general';
    this.editTrainingDescription = '';
    this.trainingSaveError.set('');
    this.showAddTraining = true;
  }

  protected editTraining(training: Training) {
    this.editingTraining.set(training);
    this.editTrainingName = training.name;
    this.editTrainingProvider = training.provider || '';
    this.editTrainingCategory = training.category;
    this.editTrainingDescription = training.description || '';
    this.trainingSaveError.set('');
    this.showAddTraining = true;
  }

  protected closeTrainingDialog() {
    this.showAddTraining = false;
    this.editingTraining.set(null);
  }

  protected saveTraining() {
    if (!this.editTrainingName.trim()) {
      this.trainingSaveError.set('Eğitim adı zorunludur');
      return;
    }

    const payload = {
      name: this.editTrainingName.trim(),
      provider: this.editTrainingProvider.trim() || undefined,
      category: this.editTrainingCategory,
      description: this.editTrainingDescription.trim() || undefined,
    };

    const existing = this.editingTraining();
    const obs = existing
      ? this.trainingService.update(existing.id, payload)
      : this.trainingService.create(payload);

    obs.subscribe({
      next: () => { this.closeTrainingDialog(); this.load(); this.toast.success(existing ? 'Eğitim güncellendi' : 'Eğitim oluşturuldu', ''); },
      error: (err) => { this.trainingSaveError.set(err.message || 'Kaydedilemedi'); },
    });
  }

  protected deleteTraining(training: Training) {
    if (!confirm(`"${training.name}" eğitimini silmek istediğinize emin misiniz?`)) return;
    this.trainingService.delete(training.id).subscribe({
      next: () => { this.load(); this.toast.success('Eğitim silindi', ''); },
      error: () => this.toast.error('Hata', 'Silinemedi'),
    });
  }

  // Assignment
  protected openAssign(training: Training) {
    this.assigningTraining.set(training);
    this.assignPersonnelId = '';
    this.assignIssueDate = '';
    this.assignExpiryDate = '';
    this.assignDocumentUrl = '';
    this.assignSaveError.set('');
  }

  protected closeAssign() {
    this.assigningTraining.set(null);
  }

  protected saveAssignment() {
    const training = this.assigningTraining();
    if (!training || !this.assignPersonnelId) {
      this.assignSaveError.set('Personel seçin');
      return;
    }

    this.trainingService.assign(this.assignPersonnelId, {
      trainingId: training.id,
      issueDate: this.assignIssueDate ? new Date(this.assignIssueDate).toISOString() : undefined,
      expiryDate: this.assignExpiryDate ? new Date(this.assignExpiryDate).toISOString() : undefined,
      documentUrl: this.assignDocumentUrl || undefined,
    }).subscribe({
      next: () => { this.closeAssign(); this.load(); this.toast.success('Eğitim atandı', ''); },
      error: (err) => { this.assignSaveError.set(err.message || 'Atanamadı'); },
    });
  }

  protected editAssignment(pt: PersonnelTrainingItem) {
    this.editTrainingName = pt.training?.name || '';
    this.editTrainingProvider = '';
    this.editTrainingCategory = 'general';
    this.editTrainingDescription = '';
    this.trainingSaveError.set('');

    // Set assign dialog for editing this assignment
    this.assigningTraining.set(pt.training || null);
    this.assignPersonnelId = pt.personnelId;
    this.assignIssueDate = pt.issueDate ? pt.issueDate.split('T')[0] : '';
    this.assignExpiryDate = pt.expiryDate ? pt.expiryDate.split('T')[0] : '';
    this.assignSaveError.set('');
  }

  protected removeAssignment(pt: PersonnelTrainingItem) {
    if (!confirm('Bu atamayı kaldırmak istediğinize emin misiniz?')) return;
    this.trainingService.removeAssignment(pt.id).subscribe({
      next: () => { this.load(); this.toast.success('Atama kaldırıldı', ''); },
      error: () => this.toast.error('Hata', 'Kaldırılamadı'),
    });
  }

  // Export
  protected exportExcel() {
    const params = new URLSearchParams();
    if (this.statusFilter()) params.set('status', this.statusFilter());
    window.open(`${environment.apiUrl}/trainings/export/excel?${params.toString()}`, '_blank');
  }

  protected exportPdf() {
    const params = new URLSearchParams();
    if (this.statusFilter()) params.set('status', this.statusFilter());
    window.open(`${environment.apiUrl}/trainings/export/pdf?${params.toString()}`, '_blank');
  }
}
