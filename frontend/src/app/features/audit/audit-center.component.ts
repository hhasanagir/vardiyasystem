import { Component, inject, OnInit, OnDestroy, signal, computed, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, takeUntil, finalize, catchError, of } from 'rxjs';
import { RouterModule } from '@angular/router';
import { AuditService, type SuspiciousActivity } from '../../services/audit.service';
import { NotificationService } from '../../services/notification.service';
import type { AuditLogEntry, AuditQueryFilters, AuditStatistics } from '../../domain/models/audit-log';

@Component({
  selector: 'app-audit-center',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './audit-center.component.html',
  styleUrl: './audit-center.component.scss',
})
export class AuditCenterComponent implements OnInit, OnDestroy {
  private auditService = inject(AuditService);
  private notification = inject(NotificationService);
  private destroy$ = new Subject<void>();
  readonly Math = Math;
  readonly Object = Object;

  entries = signal<AuditLogEntry[]>([]);
  paginatedData = signal<{ data: AuditLogEntry[]; total: number; pages: number } | null>(null);
  statistics = signal<AuditStatistics | null>(null);
  suspicious = signal<SuspiciousActivity[]>([]);
  isLoading = signal(false);
  selectedEntry = signal<AuditLogEntry | null>(null);
  showFlagInput = signal(false);
  flagReason = '';

  pageSize = 50;
  currentPage = signal(1);

  totalPages = computed(() => {
    const total = this.paginatedData()?.total || 0;
    return Math.max(1, Math.ceil(total / this.pageSize));
  });

  pageNumbers = computed(() => {
    const total = this.totalPages();
    const current = this.currentPage();
    const pages: number[] = [];
    const start = Math.max(1, current - 2);
    const end = Math.min(total, current + 2);
    for (let i = start; i <= end; i++) pages.push(i);
    return pages;
  });

  filters: AuditQueryFilters = {
    startDate: '',
    endDate: '',
    actionType: '',
    entityType: '',
    status: '',
    search: '',
    limit: this.pageSize,
    offset: 0,
  };

  ngOnInit() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    this.filters.endDate = now.toISOString().split('T')[0];
    this.filters.startDate = thirtyDaysAgo.toISOString().split('T')[0];
    this.loadAll();
  }

  ngOnDestroy() { this.destroy$.next(); this.destroy$.complete(); }

  loadAll() {
    this.loadLogs();
    this.loadStatistics();
    this.loadSuspicious();
  }

  loadLogs() {
    this.isLoading.set(true);
    this.filters.limit = this.pageSize;
    this.filters.offset = (this.currentPage() - 1) * this.pageSize;

    this.auditService.findAll(this.filters).pipe(
      takeUntil(this.destroy$),
      finalize(() => this.isLoading.set(false)),
      catchError(() => of({ data: [], total: 0, pages: 0 })),
    ).subscribe(res => {
      this.paginatedData.set(res);
      this.entries.set(res.data || []);
    });
  }

  loadStatistics() {
    if (!this.filters.startDate || !this.filters.endDate) return;
    this.auditService.getStatistics(this.filters.startDate, this.filters.endDate)
      .pipe(takeUntil(this.destroy$), catchError(() => of(null)))
      .subscribe(stats => this.statistics.set(stats));
  }

  loadSuspicious() {
    this.auditService.getSuspicious()
      .pipe(takeUntil(this.destroy$), catchError(() => of([])))
      .subscribe(s => this.suspicious.set(s));
  }

  applyFilters() {
    this.currentPage.set(1);
    this.loadAll();
  }

  refresh() { this.loadAll(); }

  goToPage(page: number) {
    this.currentPage.set(page);
    this.loadLogs();
  }

  firstPage() { this.currentPage.set(1); this.loadLogs(); }
  lastPage() { this.currentPage.set(this.totalPages()); this.loadLogs(); }
  prevPage() { if (this.currentPage() > 1) { this.currentPage.update(p => p - 1); this.loadLogs(); } }
  nextPage() { if (this.currentPage() < this.totalPages()) { this.currentPage.update(p => p + 1); this.loadLogs(); } }

  openDetail(entry: AuditLogEntry) {
    this.selectedEntry.set(entry);
    this.showFlagInput.set(false);
    this.flagReason = '';
  }

  closeDetail() { this.selectedEntry.set(null); }

  toggleFlag(entry: AuditLogEntry) {
    if (entry.isFlagged) {
      this.unflagEntry(entry);
    } else {
      const reason = prompt('İşaretleme sebebi:');
      if (reason) {
        this.auditService.flagEntry(entry.id, reason)
          .pipe(catchError(() => of(null)))
          .subscribe(() => {
            entry.isFlagged = true;
            entry.flagReason = reason;
            this.entries.update(e => [...e]);
            this.notification.success('İşaretlendi', 'Kayıt işaretlendi.');
          });
      }
    }
  }

  flagEntry(entry: AuditLogEntry) {
    if (!this.flagReason.trim()) return;
    this.auditService.flagEntry(entry.id, this.flagReason)
      .pipe(catchError(() => of(null)))
      .subscribe(() => {
        entry.isFlagged = true;
        entry.flagReason = this.flagReason;
        this.entries.update(e => [...e]);
        this.selectedEntry.set({ ...entry });
        this.showFlagInput.set(false);
        this.notification.success('İşaretlendi', 'Kayıt işaretlendi.');
      });
  }

  unflagEntry(entry: AuditLogEntry) {
    this.auditService.unflagEntry(entry.id)
      .pipe(catchError(() => of(null)))
      .subscribe(() => {
        entry.isFlagged = false;
        this.entries.update(e => [...e]);
        this.selectedEntry.set({ ...entry, isFlagged: false });
        this.notification.success('İşaret Kaldırıldı', 'Kayıt işareti kaldırıldı.');
      });
  }

  getSelected() {
    return this.selectedEntry()!;
  }

  formatValue(val: unknown): string {
    if (val === null || val === undefined) return '-';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  }
}
