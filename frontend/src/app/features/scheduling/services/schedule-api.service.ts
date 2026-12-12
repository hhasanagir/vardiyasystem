import { Injectable, inject, signal } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService, type ApiError } from '../../../core/api/api.service';
import type {
  Schedule,
  AssignmentDTO,
  VersionSnapshot,
  ValidationResult,
  ScheduleCapacityReport,
  RosterMember,
  LeaveRequestDTO,
} from '../models';

/** Real audited activity row returned by GET /schedules/activities (P2-16). */
export interface ScheduleActivity {
  id: string;
  type: string;
  message: string;
  timestamp: string;
  employeeName?: string;
}

@Injectable({ providedIn: 'root' })
export class ScheduleApiService {
  private readonly api = inject(ApiService);
  private readonly _loading = signal(false);
  private readonly _error = signal<ApiError | null>(null);

  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();

  private static readonly BASE = '/schedules-ddd';

  list(params?: { unitId?: string; month?: number; year?: number; status?: string }): Observable<Schedule[]> {
    const queryParams: Record<string, string> = {};
    if (params?.unitId) queryParams['unitId'] = params.unitId;
    if (params?.month) queryParams['month'] = String(params.month);
    if (params?.year) queryParams['year'] = String(params.year);
    if (params?.status) queryParams['status'] = params.status;

    return this.api.get<Schedule[]>(ScheduleApiService.BASE, { params: queryParams });
  }

  getById(id: string): Observable<Schedule> {
    return this.api.get<Schedule>(`${ScheduleApiService.BASE}/${id}`);
  }

  create(body: { unitId: string; month: number; year: number }): Observable<Schedule> {
    return this.api.post<Schedule>(ScheduleApiService.BASE, body);
  }

  /**
   * Active personnel of the schedule's unit. The grid needs this roster to show
   * rows for people who do not have an assignment in the period yet.
   */
  listRoster(unitId: string): Observable<RosterMember[]> {
    return this.api.get<RosterMember[]>('/personnel', {
      params: { unitId, isActive: 'true' },
    });
  }

  /**
   * Organization-scoped leave rows. The workspace filters them to the visible
   * unit/month; the endpoint has no unit parameter today.
   */
  listLeaveRequests(): Observable<LeaveRequestDTO[]> {
    return this.api.get<LeaveRequestDTO[]>('/leave-requests');
  }

  addAssignment(
    scheduleId: string,
    dto: Omit<AssignmentDTO, 'id' | 'scheduleId'>,
    expectedVersion?: number,
  ): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.post<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/assignments`,
      dto,
      { params },
    );
  }

  overrideAssignment(
    scheduleId: string,
    body: {
      assignmentParams: Omit<AssignmentDTO, 'id' | 'scheduleId'>;
      overrideReason: string;
      violatedRules: string[];
    },
    expectedVersion?: number,
  ): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.post<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/assignments/override`,
      body,
      { params },
    );
  }

  updateAssignment(
    scheduleId: string,
    assignmentId: string,
    changes: Partial<Pick<AssignmentDTO, 'deviceId' | 'shiftType' | 'startTime' | 'endTime' | 'kind' | 'personnelGroupId' | 'shiftTemplateId'>>,
    expectedVersion?: number,
  ): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.put<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/assignments/${assignmentId}`,
      changes,
      { params },
    );
  }

  removeAssignment(
    scheduleId: string,
    assignmentId: string,
    expectedVersion?: number,
  ): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.delete<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/assignments/${assignmentId}`,
      { params },
    );
  }

  submitForReview(scheduleId: string, comment?: string, expectedVersion?: number): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.post<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/submit-for-review`,
      { comment },
      { params },
    );
  }

  approve(scheduleId: string, comment?: string, expectedVersion?: number): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.post<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/approve`,
      { comment },
      { params },
    );
  }

  reject(scheduleId: string, reason: string, expectedVersion?: number): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.post<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/reject`,
      { reason },
      { params },
    );
  }

  publish(scheduleId: string, expectedVersion?: number): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.post<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/publish`,
      {},
      { params },
    );
  }

  archive(scheduleId: string, expectedVersion?: number): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.post<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/archive`,
      {},
      { params },
    );
  }

  revertToDraft(scheduleId: string, expectedVersion?: number): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.post<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/revert-to-draft`,
      {},
      { params },
    );
  }

  rollback(
    scheduleId: string,
    targetVersion: number,
    reason: string,
    expectedVersion?: number,
  ): Observable<Schedule> {
    const params = this.buildVersionParams(expectedVersion);
    return this.api.post<Schedule>(
      `${ScheduleApiService.BASE}/${scheduleId}/rollback`,
      { targetVersion, reason },
      { params },
    );
  }

  getVersion(scheduleId: string, version: number): Observable<VersionSnapshot | null> {
    return this.api.get<VersionSnapshot | null>(
      `${ScheduleApiService.BASE}/${scheduleId}/versions/${version}`,
    );
  }

  validate(scheduleId: string): Observable<ValidationResult> {
    return this.api.post<ValidationResult>(
      `${ScheduleApiService.BASE}/${scheduleId}/validate`,
      {},
    );
  }

  /** Faz 2 — read-only capacity / coverage breakdown (single source of truth). */
  getCapacity(scheduleId: string): Observable<ScheduleCapacityReport> {
    return this.api.get<ScheduleCapacityReport>(
      `${ScheduleApiService.BASE}/${scheduleId}/capacity`,
    );
  }

  /** Tenant-scoped audit feed; the backend derives the org from the JWT. */
  getActivities(limit = 10): Observable<ScheduleActivity[]> {
    return this.api.get<ScheduleActivity[]>('/schedules/activities', {
      params: { limit: String(limit) },
    });
  }

  private buildVersionParams(expectedVersion?: number): Record<string, string> | undefined {
    if (expectedVersion !== undefined) {
      return { expectedVersion: String(expectedVersion) };
    }
    return undefined;
  }
}
