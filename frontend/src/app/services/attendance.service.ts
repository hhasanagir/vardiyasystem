import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';

export interface AttendanceAssignment {
  id: string;
  personnelId: string;
  deviceId?: string | null;
  date: string;
  shiftType: string;
  startTime: string;
  endTime: string;
  isConfirmed?: boolean;
  device?: { id: string; name?: string; code?: string };
}

export interface TodayAttendance {
  date: string;
  status: 'none' | 'active' | 'completed';
  clockIn: string | null;
  clockOut: string | null;
  assignment: AttendanceAssignment | null;
}

/** Row returned by clock-in/clock-out. */
export interface AttendanceRecord {
  id: string;
  userId: string;
  assignmentId?: string | null;
  date: string;
  clockIn?: string | null;
  clockOut?: string | null;
  status: string;
  notes?: string | null;
  ipAddress?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface AttendanceHistoryItem {
  id: string;
  date: string;
  status: string;
  clockIn: string;
  clockOut: string;
  duration: number | null;
  deviceName: string | null;
}

export interface MonthlyStats {
  totalDays: number;
  totalHours: number;
  avgHoursPerDay: number;
  onTimeRate: number;
  overtimeHours?: number;
  nightShifts?: number;
  weekendShifts?: number;
  completedShifts?: number;
  mostUsedDevice?: string | null;
}

@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private http = inject(HttpClient);
  private baseUrl = '/api/v1/attendance';

  getToday(): Observable<TodayAttendance> {
    return this.http.get<TodayAttendance>(`${this.baseUrl}/today`).pipe(
      catchError(err => {
        console.error('Attendance getToday failed:', err);
        return throwError(() => err);
      }),
    );
  }

  getHistory(limit = 30): Observable<AttendanceHistoryItem[]> {
    return this.http.get<AttendanceHistoryItem[]>(`${this.baseUrl}/history?limit=${limit}`).pipe(
      catchError(err => {
        console.error('Attendance getHistory failed:', err);
        return throwError(() => err);
      }),
    );
  }

  getStats(month: number, year: number): Observable<MonthlyStats> {
    return this.http.get<MonthlyStats>(`${this.baseUrl}/stats?month=${month}&year=${year}`).pipe(
      catchError(err => {
        console.error('Attendance getStats failed:', err);
        return throwError(() => err);
      }),
    );
  }

  clockIn(assignmentId?: string): Observable<AttendanceRecord> {
    return this.http.post<AttendanceRecord>(`${this.baseUrl}/clock-in`, { assignmentId }).pipe(
      catchError(err => {
        console.error('Attendance clockIn failed:', err);
        return throwError(() => err);
      }),
    );
  }

  clockOut(): Observable<AttendanceRecord> {
    return this.http.post<AttendanceRecord>(`${this.baseUrl}/clock-out`, {}).pipe(
      catchError(err => {
        console.error('Attendance clockOut failed:', err);
        return throwError(() => err);
      }),
    );
  }
}
