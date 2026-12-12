import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap, catchError, throwError, from, concatMap, scan, last, of } from 'rxjs';
import { ScheduleApiService } from './schedule-api.service';
import { ScheduleStore } from '../store/schedule.store';
import type { Schedule, AssignmentDTO, ValidationResult } from '../models';

@Injectable({ providedIn: 'root' })
export class ScheduleCommandService {
  private readonly api = inject(ScheduleApiService);
  private readonly store = inject(ScheduleStore);
  private readonly _executing = signal(false);

  readonly executing = this._executing.asReadonly();

  createSchedule(unitId: string, month: number, year: number): Observable<Schedule> {
    this._executing.set(true);
    return this.api.create({ unitId, month, year }).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  loadSchedule(scheduleId: string): Observable<Schedule> {
    this._executing.set(true);
    return this.api.getById(scheduleId).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  loadSchedules(params?: { unitId?: string; month?: number; year?: number }): Observable<Schedule[]> {
    this._executing.set(true);
    return this.api.list(params).pipe(
      tap(schedules => this.store.loadSchedules(schedules)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  addAssignment(scheduleId: string, dto: Omit<AssignmentDTO, 'id' | 'scheduleId'>): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.addAssignment(scheduleId, dto, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  /**
   * Adds several assignments one after another. Each add reloads the store and
   * therefore uses the next expected version, so a range write cannot race its
   * own optimistic-lock check. Emits the number of created assignments and
   * aborts on the first failure.
   */
  bulkAddAssignments(
    scheduleId: string,
    payloads: ReadonlyArray<Omit<AssignmentDTO, 'id' | 'scheduleId'>>,
  ): Observable<number> {
    if (payloads.length === 0) return of(0);
    return from(payloads).pipe(
      concatMap(payload => this.addAssignment(scheduleId, payload)),
      scan(count => count + 1, 0),
      last(),
    );
  }

  /**
   * Moves an assignment to another person/day without a backend date/personnel
   * update: the target is created first, then the source is removed. Creating
   * first means a rejected target (409) leaves the original row untouched.
   */
  moveAssignment(
    scheduleId: string,
    assignmentId: string,
    payload: Omit<AssignmentDTO, 'id' | 'scheduleId'>,
  ): Observable<Schedule> {
    return this.addAssignment(scheduleId, payload).pipe(
      concatMap(() => this.removeAssignment(scheduleId, assignmentId)),
    );
  }

  overrideAssignment(
    scheduleId: string,
    dto: Omit<AssignmentDTO, 'id' | 'scheduleId'>,
    reason: string,
    violatedRules: string[],
  ): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.overrideAssignment(scheduleId, { assignmentParams: dto, overrideReason: reason, violatedRules }, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  updateAssignment(
    scheduleId: string,
    assignmentId: string,
    changes: Partial<Pick<AssignmentDTO, 'deviceId' | 'shiftType' | 'startTime' | 'endTime' | 'kind'>>,
  ): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.updateAssignment(scheduleId, assignmentId, changes, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  removeAssignment(scheduleId: string, assignmentId: string): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.removeAssignment(scheduleId, assignmentId, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  /**
   * Applies one change to several assignments. The API is versioned per call, so
   * the updates run sequentially through the existing command (each response
   * reloads the store) instead of firing parallel requests with a stale version.
   * Emits the number of assignments updated; the first failure aborts the run.
   */
  bulkUpdateAssignments(
    scheduleId: string,
    assignmentIds: readonly string[],
    changes: Partial<Pick<AssignmentDTO, 'deviceId' | 'shiftType' | 'startTime' | 'endTime' | 'kind'>>,
  ): Observable<number> {
    if (assignmentIds.length === 0) return of(0);
    return from(assignmentIds).pipe(
      concatMap(id => this.updateAssignment(scheduleId, id, changes)),
      scan(count => count + 1, 0),
      last(),
    );
  }

  /** Sequentially removes several assignments. Emits the number removed. */
  bulkRemoveAssignments(scheduleId: string, assignmentIds: readonly string[]): Observable<number> {
    if (assignmentIds.length === 0) return of(0);
    return from(assignmentIds).pipe(
      concatMap(id => this.removeAssignment(scheduleId, id)),
      scan(count => count + 1, 0),
      last(),
    );
  }

  submitForReview(scheduleId: string, comment?: string): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.submitForReview(scheduleId, comment, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  approve(scheduleId: string, comment?: string): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.approve(scheduleId, comment, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  reject(scheduleId: string, reason: string): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.reject(scheduleId, reason, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  publish(scheduleId: string): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.publish(scheduleId, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  archive(scheduleId: string): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.archive(scheduleId, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  revertToDraft(scheduleId: string): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.revertToDraft(scheduleId, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  rollback(scheduleId: string, targetVersion: number, reason: string): Observable<Schedule> {
    const current = this.store.schedule();
    const version = current?.version;
    this._executing.set(true);
    return this.api.rollback(scheduleId, targetVersion, reason, version).pipe(
      tap(schedule => this.store.loadSchedule(schedule)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }

  validate(scheduleId: string): Observable<ValidationResult> {
    this._executing.set(true);
    return this.api.validate(scheduleId).pipe(
      tap(result => this.store.setValidation(result)),
      tap(() => this._executing.set(false)),
      catchError(err => { this._executing.set(false); return throwError(() => err); }),
    );
  }
}
