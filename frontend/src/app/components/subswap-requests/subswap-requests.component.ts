import { Component, OnInit, OnDestroy, signal, computed, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { TableModule } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { DialogModule } from 'primeng/dialog';
import { SelectModule } from 'primeng/select';
import { MessageService } from 'primeng/api';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SwapRequestService } from '../../services/swap-request.service';
import { ScheduleService } from '../../services/schedule.service';
import { Employee, SwapRequest } from '../../domain/models';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AuthService } from '../../services/auth.service';
import { AuthorizationService } from '../../services/authorization.service';
import { translateAssignmentErrorPayload } from '../../core/utils/assignment-errors';

@Component({
  selector: 'app-swap-requests',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    FormsModule,
    CardModule,
    TableModule,
    ButtonModule,
    TagModule,
    ToastModule,
    DialogModule,
    SelectModule,
    ProgressSpinnerModule
  ],
  providers: [MessageService],
  templateUrl: './subswap-requests.component.html',
  styleUrl: './subswap-requests.component.scss',
})
export class SwapRequestsComponent implements OnInit, OnDestroy {
  private swapService = inject(SwapRequestService);
  private scheduleService = inject(ScheduleService);
  private authService = inject(AuthService);
  private authz = inject(AuthorizationService);
  private messageService = inject(MessageService);
  private destroy$ = new Subject<void>();

  requests = signal<SwapRequest[]>([]);
  employees = signal<Employee[]>([]);
  availableShifts = signal<Array<{ label: string; value: string }>>([]);
  isLoading = signal(false);
  isSubmitting = signal(false);
  showDialog = false;

  selectedShiftId = '';
  targetEmployeeId = '';
  reason = '';

  ngOnInit() {
    this.loadData();
  }

  isAdmin() {
    return this.authService.isAdmin();
  }

  /**
   * Whether the current actor may action this swap request.
   * SUPERVISOR+ → any request in their organization (backend enforces org).
   * FIELD_SUPERVISOR → only their own unit (defense-in-depth; backend enforces).
   */
  isActionable(req: SwapRequest & { unitId?: string; requesterShift?: { unitId?: string } }): boolean {
    if (this.authz.isFieldSupervisor()) {
      const ownUnit = this.authz.getScopedUnit();
      if (!ownUnit) return false;
      const reqUnit = req.unitId || req.requesterShift?.unitId;
      return !!reqUnit && reqUnit === ownUnit;
    }
    return this.authz.isSupervisor() || this.isAdmin();
  }

  readonly filteredRequests = computed(() => {
    const list = this.requests();
    if (!this.authz.isFieldSupervisor()) return list;
    const ownUnit = this.authz.getScopedUnit();
    if (!ownUnit) return [];
    return list.filter(req => {
      const r = req as SwapRequest & { unitId?: string; requesterShift?: { unitId?: string } };
      return (r.unitId || r.requesterShift?.unitId) === ownUnit;
    });
  });

  loadData() {
    this.isLoading.set(true);
    Promise.all([
      this.swapService.getAll().toPromise(),
      this.scheduleService.getAllEmployees().toPromise(),
      this.scheduleService.getAll().toPromise()
    ]).then(([requests, employees, shifts]) => {
      this.requests.set(requests || []);
      this.employees.set(employees || []);
      this.availableShifts.set((shifts || []).map((s) => {
        const shift = s as { id: string; date: string; shift?: { name?: string } };
        const dateStr = new Date(shift.date).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' });
        return { label: dateStr + ' - ' + (shift.shift?.name || ''), value: shift.id };
      }));
      this.isLoading.set(false);
    }).catch(() => this.isLoading.set(false));
  }

  submitRequest() {
    if (!this.selectedShiftId) {
      this.messageService.add({ severity: 'warn', summary: 'Uyarı', detail: 'Vardiya seçin' });
      return;
    }
    this.isSubmitting.set(true);
    this.swapService.create({
      requesterShiftId: this.selectedShiftId,
      targetEmployeeId: this.targetEmployeeId || undefined,
      reason: this.reason || undefined
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: 'Başarılı', detail: 'Talep gönderildi' });
        this.showDialog = false;
        this.loadData();
        this.isSubmitting.set(false);
      },
      error: () => {
        this.messageService.add({ severity: 'error', summary: 'Hata', detail: 'Talep gönderilemedi' });
        this.isSubmitting.set(false);
      }
    });
  }

  approve(id: string) {
    this.swapService.approve(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.messageService.add({ severity: 'success', summary: 'Onaylandı', detail: 'Talep onaylandı' });
        this.loadData();
      },
      error: (err: unknown) => {
        const reason = this.swapErrorReason(err);
        this.messageService.add({ severity: 'error', summary: 'Onay Başarısız', detail: reason });
        this.loadData();
      }
    });
  }

  reject(id: string) {
    this.swapService.reject(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.messageService.add({ severity: 'info', summary: 'Reddedildi', detail: 'Talep reddedildi' });
        this.loadData();
      },
      error: (err: unknown) => {
        const reason = this.swapErrorReason(err);
        this.messageService.add({ severity: 'error', summary: 'Red İşlemi Başarısız', detail: reason });
        this.loadData();
      }
    });
  }

  private swapErrorReason(err: unknown): string {
    const e = err as { error?: unknown; message?: string; violations?: unknown[] };
    const body = e?.error && typeof e.error === 'object' ? e.error as Record<string, unknown> : null;
    const message = (typeof body?.['message'] === 'string' ? body['message'] : undefined) || e?.message;
    const rawViolations = Array.isArray(body?.['violations']) ? body['violations'] : e?.violations;
    const violations = Array.isArray(rawViolations)
      ? rawViolations.filter((v): v is { message?: string; rule?: string; severity?: string } => !!v && typeof v === 'object')
      : undefined;
    return translateAssignmentErrorPayload({ message, violations })?.message ||
      message ||
      'İşlem gerçekleştirilemedi.';
  }

  getSeverity(status: string): 'success' | 'warn' | 'danger' {
    if (status === 'approved') return 'success';
    if (status === 'rejected') return 'danger';
    return 'warn';
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}