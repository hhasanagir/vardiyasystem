import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../environments';
import { AuthService } from './auth.service';

export interface NotificationItem {
  id: string;
  organizationId: string;
  type: string;
  priority: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  senderId?: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  recipients: {
    id?: string;
    userId: string;
    isRead: boolean;
    readAt?: string;
    isDeleted: boolean;
  }[];
}

/** Row consumed by the notification-center UI. */
export interface NotificationRecipientInfo {
  /** Notification id — this is what the backend read/delete endpoints accept. */
  id: string;
  recipientId?: string;
  userId?: string;
  isRead: boolean;
  readAt?: string;
  isDeleted: boolean;
  createdAt: string;
  notification: NotificationItem;
}

export interface UnreadCountByType {
  type: string;
  count: number;
}

export interface NotificationPreferences {
  pushEnabled: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  announcementEnabled: boolean;
  trainingReminders: boolean;
  scheduleReminders: boolean;
  emergencyAlerts: boolean;
  quietHoursStart?: string;
  quietHoursEnd?: string;
}

export interface NotificationStatsOverview {
  total: number;
  byType: UnreadCountByType[];
  byPriority: Array<{ priority: string; count: number }>;
  byStatus: Array<{ status: string; count: number }>;
}

export interface FailedNotificationDelivery {
  id: string;
  notificationId: string;
  recipientId: string;
  channel: string;
  status: string;
  deliveredAt?: string | null;
  readAt?: string | null;
  clickedAt?: string | null;
  failedAt?: string | null;
  errorMessage?: string | null;
  attemptCount: number;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  notification: {
    id: string;
    title: string;
    type: string;
    priority: string;
    organizationId: string;
  };
}

export interface FailedDeliveryPage {
  data: FailedNotificationDelivery[];
  total: number;
  limit: number;
  offset: number;
}

export interface NotificationListResponse {
  data: NotificationItem[];
  total: number;
  limit: number;
  offset: number;
}

export interface NotificationPage {
  data: NotificationRecipientInfo[];
  total: number;
  limit: number;
  offset: number;
  totalPages: number;
}

@Injectable({ providedIn: 'root' })
export class NotificationsApiService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private apiUrl = `${environment.apiUrl}/notifications`;

  /**
   * Backend GET /notifications uses `offset`/`limit` and returns a flat
   * { data, total, limit, offset } body. The UI keeps its page number, so the
   * conversion happens here and the component does not need to know.
   */
  getMyNotifications(params?: {
    page?: number;
    limit?: number;
    type?: string;
    priority?: string;
    isRead?: boolean;
  }): Observable<NotificationPage> {
    const page = Math.max(1, params?.page ?? 1);
    const limit = Math.max(1, params?.limit ?? 20);
    let httpParams = new HttpParams()
      .set('limit', String(limit))
      .set('offset', String((page - 1) * limit));

    if (params?.type) httpParams = httpParams.append('types[]', params.type);
    if (params?.priority) httpParams = httpParams.append('priorities[]', params.priority);
    if (params?.isRead !== undefined && params?.isRead !== null) {
      httpParams = httpParams.set('isRead', String(params.isRead));
    }

    return this.http.get<NotificationListResponse>(this.apiUrl, { params: httpParams }).pipe(
      map(res => ({
        data: (res?.data ?? []).map(notification => this.toRecipientInfo(notification)),
        total: res?.total ?? 0,
        limit: res?.limit ?? limit,
        offset: res?.offset ?? 0,
        totalPages: Math.ceil((res?.total ?? 0) / (res?.limit ?? limit)),
      })),
    );
  }

  getUnreadCount(): Observable<{ count: number }> {
    return this.http.get<{ count: number }>(`${this.apiUrl}/unread-count`);
  }

  getUnreadByType(): Observable<UnreadCountByType[]> {
    // Backend returns a plain { TYPE: count } map; normalize it for the UI.
    return this.http.get<Record<string, number>>(`${this.apiUrl}/unread-by-type`).pipe(
      map(res => Object.entries(res ?? {}).map(([type, count]) => ({ type, count }))),
    );
  }

  getById(id: string): Observable<NotificationRecipientInfo | null> {
    return this.http.get<{ data: NotificationItem | null }>(`${this.apiUrl}/${id}`).pipe(
      map(res => res?.data ? this.toRecipientInfo(res.data) : null),
    );
  }

  markRead(id: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/${id}/read`, {});
  }

  markAllRead(): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/read-all`, {});
  }

  markClicked(id: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/${id}/clicked`, {});
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  getPreferences(): Observable<NotificationPreferences> {
    return this.http.get<NotificationPreferences>(`${this.apiUrl}/preferences`);
  }

  updatePreferences(prefs: Partial<NotificationPreferences>): Observable<NotificationPreferences> {
    return this.http.post<NotificationPreferences>(`${this.apiUrl}/preferences`, prefs);
  }

  getStats(): Observable<NotificationStatsOverview> {
    return this.http.get<NotificationStatsOverview>(`${this.apiUrl}/stats/overview`);
  }

  getFailedDeliveries(): Observable<FailedDeliveryPage> {
    return this.http.get<FailedDeliveryPage>(`${this.apiUrl}/stats/failed`);
  }

  retryFailed(id: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/stats/failed/${id}/retry`, {});
  }

  private toRecipientInfo(notification: NotificationItem): NotificationRecipientInfo {
    const userId = this.auth.user()?.id;
    const recipient = (notification.recipients ?? []).find(r => !userId || r.userId === userId)
      ?? notification.recipients?.[0];
    return {
      id: notification.id,
      recipientId: recipient?.id,
      userId: recipient?.userId,
      isRead: recipient?.isRead ?? false,
      readAt: recipient?.readAt,
      isDeleted: recipient?.isDeleted ?? false,
      createdAt: notification.createdAt,
      notification,
    };
  }
}
