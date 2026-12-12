import { Component, inject, signal, computed, effect, OnInit, OnDestroy, ChangeDetectionStrategy, ViewChild, HostListener } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, takeUntil, switchMap, of, catchError, tap } from 'rxjs';
import { ScheduleCommandService } from '../../services/schedule-command.service';
import { ScheduleApiService } from '../../services/schedule-api.service';
import { ScheduleRealtimeService } from '../../services/schedule-realtime.service';
import { OfflineGuard } from '../../services/offline-guard';
import { ScheduleStore, type ScheduleTab } from '../../store/schedule.store';
import { classifyHttpError } from '../../models';
import type { Schedule } from '../../models';
import { NotificationService } from '../../../../services/notification.service';
import { RbacService } from '../../../../services/rbac.service';
import { ScheduleToolbarComponent } from '../../components/schedule-toolbar/schedule-toolbar.component';
import { ScheduleGridComponent } from '../../components/schedule-grid/schedule-grid.component';
import { ConflictPanelComponent } from '../../components/conflict-panel/conflict-panel.component';
import { ValidationPanelComponent } from '../../components/validation-panel/validation-panel.component';
import { FairnessPanelComponent } from '../../components/fairness-panel/fairness-panel.component';
import { VersionPanelComponent } from '../../components/version-panel/version-panel.component';
import { ApprovalPanelComponent } from '../../components/approval-panel/approval-panel.component';
import { GenerateDialogComponent } from '../../components/generate-dialog/generate-dialog.component';
import { PublishDialogComponent } from '../../components/publish-dialog/publish-dialog.component';
import { ConnectionIndicatorComponent } from '../../components/connection-indicator/connection-indicator.component';
import { ViewSwitcherComponent, type ViewMode } from '../../components/view-switcher/view-switcher.component';
import { FilterBarComponent } from '../../components/filter-bar/filter-bar.component';
import { BulkEditBarComponent } from '../../components/bulk-edit-bar/bulk-edit-bar.component';
import { SearchInputComponent } from '../../components/search-input/search-input.component';
import { MobileDayViewComponent } from '../../components/mobile-day-view/mobile-day-view.component';
import { PersonnelViewComponent } from '../../components/personnel-view/personnel-view.component';
import { DeviceViewComponent } from '../../components/device-view/device-view.component';
import { ConflictViewComponent } from '../../components/conflict-view/conflict-view.component';
import { CapacityPanelComponent } from '../../components/capacity-panel/capacity-panel.component';
import { canUseApprovalAction } from '../../utils/schedule-approval';
import { resolveWorkspaceSaveState, workspaceSaveLabel } from '../../utils/save-status';
import {
  DEFAULT_QUICK_ASSIGN_SHIFT,
  QUICK_ASSIGN_SHIFTS,
  buildQuickAssignPayload,
  toQuickAssignError,
  type QuickAssignCell,
} from '../../utils/quick-assign';
import { buildUndoTarget, type QuickAssignUndo } from '../../utils/quick-assign-undo';
import {
  buildRangeAssignPlan,
  lastDateOfMonth,
  rangeAssignSummary,
} from '../../utils/range-assign';
import { leaveTypeLabel } from '../../utils/availability';
import {
  buildMovePayload,
  findAssignmentAt,
  isSameGridCell,
  moveSummary,
  type AssignmentMoveTarget,
} from '../../utils/move-assignment';
import { buildGridRows, countEmptySlots, getDaysInMonth } from '../../utils/grid-utils';
import type { BulkUpdateChanges } from '../../utils/bulk-edit';
import type { ScheduleFilters } from '../../models/filter.models';
import {
  loadViewState,
  saveViewState,
  viewStateKey,
  type KeyValueStore,
} from '../../utils/view-state';

@Component({
  selector: 'app-schedule-workspace',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    ScheduleToolbarComponent,
    ScheduleGridComponent,
    ConflictPanelComponent,
    ValidationPanelComponent,
    FairnessPanelComponent,
    VersionPanelComponent,
    ApprovalPanelComponent,
    GenerateDialogComponent,
    PublishDialogComponent,
    ConnectionIndicatorComponent,
    ViewSwitcherComponent,
    FilterBarComponent,
    BulkEditBarComponent,
    SearchInputComponent,
    MobileDayViewComponent,
    PersonnelViewComponent,
    DeviceViewComponent,
    ConflictViewComponent,
    CapacityPanelComponent,
  ],
  templateUrl: './schedule-workspace.component.html',
  styleUrl: './schedule-workspace.component.scss',
})
export class ScheduleWorkspaceComponent implements OnInit, OnDestroy {
  readonly store = inject(ScheduleStore);
  readonly cmdService = inject(ScheduleCommandService);
  readonly offlineGuard = inject(OfflineGuard);
  readonly rbac = inject(RbacService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ScheduleApiService);
  private readonly realtime = inject(ScheduleRealtimeService);
  private readonly notification = inject(NotificationService);
  private readonly destroy$ = new Subject<void>();
  private capacityRequestSeq = 0;
  private rosterUnitId: string | null = null;
  private rosterRequestSeq = 0;
  private leaveUnitId: string | null = null;
  private leaveRequestSeq = 0;

  /**
   * Faz 3 — keep the capacity report in sync with the current schedule. Every
   * mutation bumps the schedule version, so this also refreshes the KPI panel
   * after a validate/generate/edit without the grid needing to know about it.
   */
  private readonly capacitySync = effect(() => {
    const id = this.store.scheduleId();
    void this.store.version();
    if (!id) {
      this.store.clearCapacity();
      return;
    }
    this.loadCapacity(id);
  });

  /**
   * Faz 3 — the grid needs people without assignments, otherwise an empty
   * period has no row and no empty cell to quick-assign into.
   */
  private readonly rosterSync = effect(() => {
    const unitId = this.store.schedule()?.unitId ?? null;
    if (!unitId) {
      this.rosterUnitId = null;
      this.rosterRequestSeq++;
      this.store.setRoster([]);
      return;
    }
    if (unitId === this.rosterUnitId) return;
    this.rosterUnitId = unitId;
    this.loadRoster(unitId);
  });

  /**
   * Faz 3 — approved leave is a read-only grid overlay. It is loaded per unit
   * and filtered to the visible month inside the store.
   */
  private readonly leaveSync = effect(() => {
    const unitId = this.store.schedule()?.unitId ?? null;
    if (!unitId) {
      this.leaveUnitId = null;
      this.leaveRequestSeq++;
      this.store.setLeaveRequests([]);
      return;
    }
    if (unitId === this.leaveUnitId) return;
    this.leaveUnitId = unitId;
    this.loadLeaveRequests(unitId);
  });

  @ViewChild('generateDialog') generateDialog!: GenerateDialogComponent;
  @ViewChild('publishDialog') publishDialog!: PublishDialogComponent;

  readonly viewMode = signal<ViewMode>('grid');
  readonly isMobile = signal(false);

  /**
   * Highlights unassigned person-days without changing coverage or writes. The
   * count reflects the rows/columns currently visible after filters/search.
   */
  readonly highlightEmpty = signal(false);
  readonly emptySlotCount = computed(() => {
    const schedule = this.store.schedule();
    if (!schedule) return 0;
    const rows = buildGridRows(
      this.store.filteredAssignments(),
      new Map(),
      new Map(),
      this.store.filteredRoster(),
    );
    return countEmptySlots(rows, getDaysInMonth(schedule.year, schedule.month));
  });

  private get viewStorage(): KeyValueStore | null {
    try {
      return typeof localStorage !== 'undefined' ? localStorage : null;
    } catch {
      return null;
    }
  }

  /**
   * Faz 3 — persist the grid view (mode, filters, search) per unit/month so a
   * supervisor returning to the period sees the same slice without re-filtering.
   */
  private readonly viewStateSync = effect(() => {
    const schedule = this.store.schedule();
    const view = this.viewMode();
    const filters = this.store.filters();
    const searchTerm = this.store.searchTerm();
    if (!schedule) return;
    saveViewState(
      this.viewStorage,
      viewStateKey(schedule.unitId, schedule.year, schedule.month),
      { view, filters, searchTerm },
    );
  });

  readonly quickAssign = signal<QuickAssignCell | null>(null);
  readonly quickAssignShift = signal<string>(DEFAULT_QUICK_ASSIGN_SHIFT);
  readonly quickAssignError = signal<string | null>(null);
  readonly quickAssignShifts = QUICK_ASSIGN_SHIFTS;

  /** 'range' reuses the quick-assign panel to add one shift across many days. */
  readonly quickAssignMode = signal<'single' | 'range'>('single');
  readonly rangeStart = signal('');
  readonly rangeEnd = signal('');
  readonly rangePreview = computed(() => {
    const target = this.quickAssign();
    const schedule = this.store.schedule();
    if (!target || !schedule) return null;
    return buildRangeAssignPlan({
      schedule,
      person: target,
      startDate: this.rangeStart(),
      endDate: this.rangeEnd(),
      shiftType: this.quickAssignShift(),
      leaveDates: this.leaveDatesFor(target.personnelId),
    }, schedule.assignments);
  });
  readonly rangeSummary = computed(() => rangeAssignSummary(this.rangePreview()));
  readonly rangeCanApply = computed(() => {
    const plan = this.rangePreview();
    return !!plan && !plan.invalidReason && plan.payloads.length > 0;
  });

  readonly quickAssignUndo = signal<QuickAssignUndo | null>(null);
  private undoDismissTimer: ReturnType<typeof setTimeout> | null = null;

  // The API enforces a minimum approver role in addition to the permission, so
  // a permission-only check can show actions that are guaranteed to 403.
  readonly canApproveAction = computed(() =>
    canUseApprovalAction(this.rbac.hasPermission('schedule.approve'), this.rbac.roleNames()),
  );
  readonly canRejectAction = computed(() =>
    canUseApprovalAction(this.rbac.hasPermission('schedule.reject'), this.rbac.roleNames()),
  );

  /**
   * Faz 5 — makes the persistence state explicit. The workspace has no local
   * draft: writes go to the API immediately, so this reports whether a write
   * is in flight, failed, or everything is already persisted.
   */
  readonly saveState = computed(() =>
    resolveWorkspaceSaveState({
      hasSchedule: this.store.schedule() !== null,
      executing: this.cmdService.executing(),
      hasError: this.store.activeError() !== null,
    }),
  );
  readonly saveStateLabel = computed(() =>
    workspaceSaveLabel(this.saveState(), this.store.version()),
  );

  readonly tabs = computed(() => [
    { id: 'conflicts' as ScheduleTab, label: 'Çakışmalar', badge: () => this.store.conflicts().length || null, badgeClass: () => 'badge-error' },
    { id: 'validation' as ScheduleTab, label: 'Doğrulama', badge: () => this.store.hardViolationCount() > 0 ? this.store.hardViolationCount() : null, badgeClass: () => 'badge-error' },
    { id: 'capacity' as ScheduleTab, label: 'Kapasite', badge: () => this.store.capacity()?.totals.emptySlots || null, badgeClass: () => 'badge-warning' },
    { id: 'fairness' as ScheduleTab, label: 'Adalet', badge: () => null, badgeClass: () => '' },
    { id: 'versions' as ScheduleTab, label: 'Sürümler', badge: () => null, badgeClass: () => '' },
    { id: 'approval' as ScheduleTab, label: 'Onay', badge: () => null, badgeClass: () => '' },
  ]);

  @HostListener('window:resize')
  onResize(): void {
    this.isMobile.set(window.innerWidth < 768);
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.quickAssign()) this.cancelQuickAssign();
    if (this.quickAssignUndo()) this.dismissUndo();
  }

  ngOnInit(): void {
    this.isMobile.set(window.innerWidth < 768);

    // Restore the persisted view state from the URL period before children are
    // created, so the filter bar and search box render the saved selections.
    const snap = this.route.snapshot.paramMap;
    const snapUnitId = snap.get('unitId');
    const snapYear = Number(snap.get('year'));
    const snapMonth = Number(snap.get('month'));
    if (snapUnitId && snapYear && snapMonth) {
      const restored = loadViewState(
        this.viewStorage,
        viewStateKey(snapUnitId, snapYear, snapMonth),
      );
      if (restored) {
        this.viewMode.set(restored.view);
        this.store.setFilters(restored.filters);
        this.store.setSearchTerm(restored.searchTerm);
      }
    }

    this.route.paramMap.pipe(
      takeUntil(this.destroy$),
      switchMap(params => {
        this.cancelQuickAssign();
        this.store.clearAssignmentSelection();
        const unitId = params.get('unitId');
        const year = Number(params.get('year'));
        const month = Number(params.get('month'));
        if (unitId && year && month) {
          this.restoreViewStateFor(unitId, year, month);
          this.store.setConnectionState(navigator.onLine ? 'connecting' : 'disconnected');
          return this.api.list({ unitId, year, month }).pipe(
            tap(schedules => {
              // A successful HTTP response means the API is reachable even when
              // there is no schedule for this unit/month yet.
              this.store.setConnectionState('connected');
              if (schedules.length > 0) {
                this.store.loadSchedule(schedules[0]);
                this.realtime.subscribe(schedules[0].id);
                this.maybeAutoValidate();
              }
            }),
            catchError(err => {
              const networkFailure = err?.statusCode === 0 || !navigator.onLine;
              this.store.setConnectionState(networkFailure ? 'disconnected' : 'connected');
              this.store.setError('Plan yüklenemedi');
              return of(null);
            }),
          );
        }
        return of(null);
      }),
    ).subscribe();

    this.route.queryParamMap.pipe(takeUntil(this.destroy$)).subscribe(params => {
      const tab = params.get('tab') as ScheduleTab | null;
      if (tab) this.store.setActiveTab(tab);
      const highlight = params.get('highlight');
      if (highlight) this.store.selectAssignment(highlight);
      const view = params.get('view') as ViewMode | null;
      if (view) this.viewMode.set(view);
    });
  }

  ngOnDestroy(): void {
    this.realtime.unsubscribe();
    if (this.undoDismissTimer) clearTimeout(this.undoDismissTimer);
    this.destroy$.next();
    this.destroy$.complete();
  }

  onViewChange(view: ViewMode): void {
    this.viewMode.set(view);
    this.router.navigate([], { relativeTo: this.route, queryParams: { view }, queryParamsHandling: 'merge' });
  }

  toggleEmptyHighlight(): void {
    this.highlightEmpty.update(value => !value);
  }

  onFilterChange(filters: ScheduleFilters): void {
    this.store.setFilters(filters);
  }

  private restoreViewStateFor(unitId: string, year: number, month: number): void {
    const restored = loadViewState(this.viewStorage, viewStateKey(unitId, year, month));
    if (!restored) return;
    this.viewMode.set(restored.view);
    this.store.setFilters(restored.filters);
    this.store.setSearchTerm(restored.searchTerm);
  }

  onUnitChange(unitId: string): void {
    this.store.clearAll();
    const params = this.route.snapshot.paramMap;
    const year = Number(params.get('year'));
    const month = Number(params.get('month'));
    if (year && month) this.router.navigate(['/app/schedules', unitId, year, month]);
  }

  onMonthChange(value: { month: number; year: number }): void {
    const unitId = this.route.snapshot.paramMap.get('unitId');
    if (unitId) this.router.navigate(['/app/schedules', unitId, value.year, value.month]);
  }

  private loadRoster(unitId: string): void {
    const seq = ++this.rosterRequestSeq;
    this.api
      .listRoster(unitId)
      .pipe(catchError(() => of(null)))
      .subscribe((roster) => {
        if (!roster || seq !== this.rosterRequestSeq) return;
        if (this.store.schedule()?.unitId !== unitId) return;
        this.store.setRoster(roster);
      });
  }

  private loadLeaveRequests(unitId: string): void {
    const seq = ++this.leaveRequestSeq;
    this.api
      .listLeaveRequests()
      .pipe(catchError(() => of([])))
      .subscribe((leaves) => {
        if (seq !== this.leaveRequestSeq) return;
        if (this.store.schedule()?.unitId !== unitId) return;
        this.store.setLeaveRequests(leaves);
      });
  }

  private leaveDatesFor(personnelId: string): Set<string> {
    const dates = this.store.approvedLeaveIndex().get(personnelId);
    return new Set(dates ? dates.keys() : []);
  }

  private loadCapacity(scheduleId: string): void {
    const seq = ++this.capacityRequestSeq;
    this.store.setCapacityLoading(true);
    this.api
      .getCapacity(scheduleId)
      .pipe(
        catchError(() => {
          if (seq === this.capacityRequestSeq) {
            this.store.setCapacityError('Kapasite raporu yüklenemedi');
          }
          return of(null);
        }),
      )
      .subscribe((report) => {
        if (seq !== this.capacityRequestSeq || !report) return;
        this.store.setCapacity(report);
      });
  }

  private async maybeAutoValidate(): Promise<void> {
    await this.rbac.ensureLoaded();
    if (this.rbac.hasPermission('schedule.validate')) this.onValidate();
  }

  onValidate(): void {
    if (!this.rbac.hasPermission('schedule.validate')) {
      this.notification.warning('Yetki', 'Plan doğrulama yetkiniz yok');
      return;
    }
    const id = this.store.scheduleId();
    if (id) {
      this.cmdService.validate(id).pipe(
        tap(() => this.notification.success('Doğrulama', 'Plan doğrulandı')),
        catchError(err => { this.handleError(err, 'validate'); return of(null); }),
      ).subscribe();
    }
  }

  onSubmitReview(): void {
    const id = this.store.scheduleId();
    if (id) {
      this.cmdService.submitForReview(id).pipe(
        tap(() => this.notification.success('İnceleme', 'Plan incelemeye gönderildi')),
        catchError(err => { this.handleError(err, 'submitForReview'); return of(null); }),
      ).subscribe();
    }
  }

  onApprove(): void {
    const id = this.store.scheduleId();
    if (id) {
      this.cmdService.approve(id).pipe(
        tap(() => this.notification.success('Onay', 'Plan onaylandi')),
        catchError(err => { this.handleError(err, 'approve'); return of(null); }),
      ).subscribe();
    }
  }

  onReject(): void {
    const id = this.store.scheduleId();
    if (id) this.cmdService.reject(id, 'Reddedildi').subscribe();
  }

  onPublish(): void {
    if (!this.offlineGuard.canExecute('publish')) {
      this.notification.warning('Çevrimdışı', 'Yayınlama işlemi çevrimdışı çalıştırılamaz');
      return;
    }
    this.publishDialog.openDialog();
  }

  onPublishConfirm(): void {
    const id = this.store.scheduleId();
    if (id) {
      this.cmdService.publish(id).pipe(
        tap(() => {
          this.notification.success('Yayın', 'Plan yayınlandı');
          this.publishDialog.reset();
        }),
        catchError(err => { this.handleError(err, 'publish'); this.publishDialog.reset(); return of(null); }),
      ).subscribe();
    }
  }

  onArchive(): void {
    const id = this.store.scheduleId();
    if (id) this.cmdService.archive(id).subscribe();
  }

  onRevertToDraft(): void {
    const id = this.store.scheduleId();
    if (id && confirm('Taslaga donmek istediginize emin misiniz?')) {
      this.cmdService.revertToDraft(id).subscribe();
    }
  }

  onRollback(targetVersion: number): void {
    const id = this.store.scheduleId();
    if (!this.offlineGuard.canExecute('rollback')) {
      this.notification.warning('Çevrimdışı', 'Geri alma işlemi çevrimdışı çalıştırılamaz');
      return;
    }
    if (id) this.cmdService.rollback(id, targetVersion, 'Geri alındı').subscribe();
  }

  onRefresh(): void {
    this.store.setActiveError(null);
    const params = this.route.snapshot.paramMap;
    const unitId = params.get('unitId');
    const year = Number(params.get('year'));
    const month = Number(params.get('month'));
    if (unitId && year && month) {
      this.cmdService.loadSchedules({ unitId, year, month }).pipe(
        catchError(err => { this.handleError(err, 'refresh'); return of(null); }),
      ).subscribe();
    }
  }

  onCreateSchedule(): void {
    const params = this.route.snapshot.paramMap;
    const unitId = params.get('unitId');
    const year = Number(params.get('year'));
    const month = Number(params.get('month'));
    if (unitId && year && month) this.cmdService.createSchedule(unitId, month, year).subscribe();
  }

  onGenerate(): void {
    this.generateDialog.openDialog();
  }

  onGenerationComplete(): void {
    this.notification.success('Uretim', 'Vardiya plani uretildi');
    void this.maybeAutoValidate();
  }

  onAssignmentClick(assignmentId: string): void {
    this.store.selectAssignment(assignmentId);
    this.router.navigate([], { relativeTo: this.route, queryParams: { highlight: assignmentId }, queryParamsHandling: 'merge' });
  }

  /**
   * Grid drag-drop move. The DDD update endpoint cannot change date/personnel,
   * so the command creates the target row and only then removes the source. A
   * rejected target (rule 409) therefore leaves the original assignment intact.
   */
  onAssignmentMove(event: { assignmentId: string; target: AssignmentMoveTarget }): void {
    const schedule = this.store.schedule();
    if (!schedule || !this.store.isEditable()) return;
    const source = schedule.assignments.find(a => a.id === event.assignmentId);
    if (!source || isSameGridCell(source, event.target)) return;

    if (findAssignmentAt(schedule.assignments, event.target)) {
      this.notification.info('Taşıma', 'Hedef hücre dolu. Önce oradaki atamayı kaldırın.');
      return;
    }
    const leave = this.store.approvedLeaveIndex().get(event.target.personnelId)?.get(event.target.date);
    if (leave) {
      this.notification.info(
        'İzin',
        `${event.target.personnelName} ${event.target.date} tarihinde izinli: ${leaveTypeLabel(leave.type)}`,
      );
      return;
    }

    const payload = buildMovePayload(source, event.target);
    const summary = moveSummary(source, event.target);
    this.cmdService.moveAssignment(schedule.id, source.id, payload).pipe(
      tap(() => this.notification.success('Taşıma', `${summary} taşındı`)),
      catchError(err => {
        this.notification.error('Taşıma', toQuickAssignError(err));
        return of(null);
      }),
    ).subscribe();
  }

  onCellClick(cell: QuickAssignCell): void {
    this.store.selectCell(cell.date);
    if (!this.store.isEditable() || !this.store.scheduleId()) return;
    const leave = this.store.approvedLeaveIndex().get(cell.personnelId)?.get(cell.date);
    if (leave) {
      this.notification.info(
        'İzin',
        `${cell.personnelName} ${cell.date} tarihinde izinli: ${leaveTypeLabel(leave.type)}`,
      );
      return;
    }
    this.quickAssign.set(cell);
    this.quickAssignShift.set(DEFAULT_QUICK_ASSIGN_SHIFT);
    this.quickAssignError.set(null);
    this.quickAssignMode.set('single');
    this.rangeStart.set(cell.date);
    const schedule = this.store.schedule();
    this.rangeEnd.set(schedule ? lastDateOfMonth(schedule.year, schedule.month) : cell.date);
  }

  onQuickAssignShiftChange(event: Event): void {
    this.quickAssignShift.set((event.target as HTMLSelectElement).value);
  }

  openRangeAssign(): void {
    this.quickAssignError.set(null);
    this.quickAssignMode.set('range');
  }

  openSingleAssign(): void {
    this.quickAssignError.set(null);
    this.quickAssignMode.set('single');
  }

  onRangeStartChange(event: Event): void {
    this.rangeStart.set((event.target as HTMLInputElement).value);
  }

  onRangeEndChange(event: Event): void {
    this.rangeEnd.set((event.target as HTMLInputElement).value);
  }

  cancelQuickAssign(): void {
    this.quickAssign.set(null);
    this.quickAssignError.set(null);
    this.quickAssignMode.set('single');
  }

  submitQuickAssign(): void {
    const target = this.quickAssign();
    const schedule = this.store.schedule();
    if (!target || !schedule) return;

    if (this.quickAssignMode() === 'range') {
      this.submitRangeAssign(target, schedule);
      return;
    }

    this.quickAssignError.set(null);
    const payload = buildQuickAssignPayload({
      schedule,
      cell: target,
      shiftType: this.quickAssignShift(),
    });

    this.cmdService.addAssignment(schedule.id, payload).pipe(
      tap(updated => {
        const undo = buildUndoTarget(
          updated,
          { personnelId: target.personnelId, date: target.date, shiftType: payload.shiftType },
          target.personnelName,
        );
        if (undo) this.startUndoWindow(undo);
        this.notification.success('Atama', `${target.personnelName} ${target.date} tarihine atandı`);
        this.cancelQuickAssign();
      }),
      catchError(err => {
        // Keep the panel open and the grid untouched: a 409 is a rule outcome,
        // not a reason to hide the whole plan behind the workspace error state.
        this.quickAssignError.set(toQuickAssignError(err));
        return of(null);
      }),
    ).subscribe();
  }

  /**
   * Writes the previewed range sequentially. Dates that already have an
   * assignment for the same person were excluded by the preview, so this can
   * never overwrite existing work; it only adds the free days.
   */
  private submitRangeAssign(target: QuickAssignCell, schedule: Schedule): void {
    this.quickAssignError.set(null);
    const plan = buildRangeAssignPlan({
      schedule,
      person: target,
      startDate: this.rangeStart(),
      endDate: this.rangeEnd(),
      shiftType: this.quickAssignShift(),
      leaveDates: this.leaveDatesFor(target.personnelId),
    }, schedule.assignments);

    if (plan.invalidReason) {
      this.quickAssignError.set(plan.invalidReason);
      return;
    }
    if (plan.payloads.length === 0) {
      this.notification.info('Aralık ataması', 'Seçilen aralıkta eklenecek boş gün yok.');
      return;
    }

    const skipped = plan.skippedDates.length + plan.leaveDates.length;
    this.cmdService.bulkAddAssignments(schedule.id, plan.payloads).pipe(
      tap(count => {
        this.notification.success(
          'Aralık ataması',
          `${target.personnelName} için ${count} gün atandı${skipped > 0 ? `, ${skipped} gün atlandı` : ''}`,
        );
        this.cancelQuickAssign();
      }),
      catchError(err => {
        this.quickAssignError.set(toQuickAssignError(err));
        return of(null);
      }),
    ).subscribe();
  }

  /** Opens the transient "undo" window for the assignment a quick-add created. */
  private startUndoWindow(undo: QuickAssignUndo): void {
    if (this.undoDismissTimer) clearTimeout(this.undoDismissTimer);
    this.quickAssignUndo.set(undo);
    this.undoDismissTimer = setTimeout(() => this.dismissUndo(), 8000);
  }

  dismissUndo(): void {
    if (this.undoDismissTimer) {
      clearTimeout(this.undoDismissTimer);
      this.undoDismissTimer = null;
    }
    this.quickAssignUndo.set(null);
  }

  /** Removes the just-created assignment through the audited command service. */
  undoQuickAssign(): void {
    const undo = this.quickAssignUndo();
    if (!undo) return;
    this.dismissUndo();
    this.cmdService.removeAssignment(undo.scheduleId, undo.assignmentId).pipe(
      tap(() => this.notification.info('Geri alındı', `${undo.personnelName} ${undo.date} ataması kaldırıldı`)),
      catchError(err => { this.handleError(err, 'undo-quick-assign'); return of(null); }),
    ).subscribe();
  }

  onAssignmentToggle(assignmentId: string): void {
    this.store.toggleAssignmentSelection(assignmentId);
  }

  onBulkApplyUpdate(changes: BulkUpdateChanges): void {
    const scheduleId = this.store.scheduleId();
    const ids = this.store.selectedAssignmentIds();
    if (!scheduleId || ids.length === 0) return;
    this.cmdService.bulkUpdateAssignments(scheduleId, ids, changes).pipe(
      tap(count => {
        this.store.clearAssignmentSelection();
        this.notification.success('Toplu düzenleme', `${count} atama güncellendi`);
      }),
      catchError(err => { this.handleError(err, 'bulk-update'); return of(null); }),
    ).subscribe();
  }

  onBulkApplyRemove(): void {
    const scheduleId = this.store.scheduleId();
    const ids = this.store.selectedAssignmentIds();
    if (!scheduleId || ids.length === 0) return;
    this.cmdService.bulkRemoveAssignments(scheduleId, ids).pipe(
      tap(count => {
        this.store.clearAssignmentSelection();
        this.notification.info('Toplu silme', `${count} atama kaldırıldı`);
      }),
      catchError(err => { this.handleError(err, 'bulk-remove'); return of(null); }),
    ).subscribe();
  }

  onBulkDismiss(): void {
    this.store.clearAssignmentSelection();
  }

  onResolveConflict(action: 'reload' | 'compare' | 'keep'): void {
    this.store.resolveVersionConflict();
    if (action === 'reload') this.onRefresh();
    else if (action === 'compare') this.store.setActiveTab('versions');
  }

  private handleError(err: unknown, context: string): void {
    const apiErr = err as { statusCode?: number; message?: string; serverVersion?: number; localVersion?: number; scheduleId?: string; hasBlocking?: boolean; violations?: Array<{ message?: string }> };
    const isVersionConflict =
      apiErr?.statusCode === 409 &&
      (typeof apiErr?.serverVersion === 'number' || typeof apiErr?.localVersion === 'number') &&
      !apiErr?.hasBlocking;
    if (isVersionConflict) {
      this.store.triggerVersionConflict(apiErr.localVersion ?? 0, apiErr.serverVersion ?? 0, apiErr.scheduleId ?? '');
    } else {
      const error = classifyHttpError(apiErr?.statusCode ?? 500, apiErr ?? {}, context);
      this.store.setActiveError(error);
      this.notification.error('Hata', error.userMessage);
    }
  }
}
