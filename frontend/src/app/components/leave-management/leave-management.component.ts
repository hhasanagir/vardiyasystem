import { Component, inject, OnInit, OnDestroy, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../services/api.service';
import { AuthService } from '../../services/auth.service';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

interface LeaveRequest {
  id: string;
  personnelId: string;
  personnelName: string;
  unit: string;
  type: 'ANNUAL' | 'SICK' | 'UNPAID' | 'MATERNITY' | 'PATERNITY' | 'COMPASSIONATE';
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  submittedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

@Component({
  selector: 'app-leave-management',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  templateUrl: './leave-management.component.html',
  styleUrl: './leave-management.component.scss',
})
export class LeaveManagementComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private destroy$ = new Subject<void>();

  requests = signal<LeaveRequest[]>([]);
  activeFilter = signal<'all' | 'PENDING' | 'APPROVED' | 'REJECTED'>('all');
  showDetailModal = signal(false);
  selectedRequest = signal<LeaveRequest | null>(null);

  filteredRequests = computed(() => {
    const filter = this.activeFilter();
    const all = this.requests();
    if (filter === 'all') return all;
    return all.filter(r => r.status === filter);
  });

  pendingCount = computed(() => this.requests().filter(r => r.status === 'PENDING').length);
  approvedCount = computed(() => this.requests().filter(r => r.status === 'APPROVED').length);
  totalDays = computed(() => this.requests().filter(r => r.status === 'APPROVED').reduce((sum, r) => sum + r.days, 0));
  thisMonthCount = computed(() => {
    const now = new Date();
    return this.requests().filter(r => {
      const start = new Date(r.startDate);
      return r.status === 'APPROVED' && start.getMonth() === now.getMonth() && start.getFullYear() === now.getFullYear();
    }).reduce((sum, r) => sum + r.days, 0);
  });

  ngOnInit() {
    this.loadRequests();
  }

  loadRequests() {
    this.api.get<LeaveRequest[]>('/leave-requests').pipe(takeUntil(this.destroy$)).subscribe({
      next: (data) => this.requests.set(data),
      error: () => {
        this.requests.set([]);
      }
    });
  }

  setFilter(filter: 'all' | 'PENDING' | 'APPROVED' | 'REJECTED') {
    this.activeFilter.set(filter);
  }

  openNewRequest() {
    // Opens new request form
  }

  viewDetails(request: LeaveRequest) {
    this.selectedRequest.set(request);
    this.showDetailModal.set(true);
  }

  approveRequest(request: LeaveRequest) {
    this.api.put(`/leave-requests/${request.id}`, { status: 'APPROVED' }).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.requests.update(list => list.map(r => r.id === request.id ? { ...r, status: 'APPROVED' as const, reviewedBy: this.auth.user()?.name, reviewedAt: new Date().toISOString() } : r));
      }
    });
  }

  rejectRequest(request: LeaveRequest) {
    this.api.put(`/leave-requests/${request.id}`, { status: 'REJECTED' }).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.requests.update(list => list.map(r => r.id === request.id ? { ...r, status: 'REJECTED' as const, reviewedBy: this.auth.user()?.name, reviewedAt: new Date().toISOString() } : r));
      },
    });
  }

  closeModal() {
    this.showDetailModal.set(false);
    this.selectedRequest.set(null);
  }

  approveAndClose() {
    const req = this.selectedRequest();
    if (req) this.approveRequest(req);
    this.closeModal();
  }

  rejectAndClose() {
    const req = this.selectedRequest();
    if (req) this.rejectRequest(req);
    this.closeModal();
  }

  getUnitLabel(unit: string): string {
    const labels: Record<string, string> = { mr: 'MR', bt: 'BT', rontgen: 'Röntgen', nukleer: 'Nükleer Tıp', onkoloji: 'Radyasyon Onkolojisi' };
    return labels[unit] || unit;
  }

  getLeaveTypeLabel(type: string): string {
    const labels: Record<string, string> = { ANNUAL: 'Yıllık', SICK: 'Hastalık', UNPAID: 'Ücretsiz', MATERNITY: 'Doğum', PATERNITY: 'Baba', COMPASSIONATE: 'Mazeret' };
    return labels[type] || type;
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = { PENDING: 'Bekliyor', APPROVED: 'Onaylandı', REJECTED: 'Reddedildi' };
    return labels[status] || status;
  }

  formatDateRange(start: string, end: string): string {
    const s = new Date(start).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
    const e = new Date(end).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${s} - ${e}`;
  }

  formatDate(date: string): string {
    return new Date(date).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
