import { Component, inject, signal, computed, OnInit, OnDestroy, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ApiService } from '../../services/api.service';
import { WebSocketService, WsNotification } from '../../services/websocket.service';
import { Subscription } from 'rxjs';

interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  isRead: boolean;
  createdAt: string;
}

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.scss',
})
export class NotificationsComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private ws = inject(WebSocketService);

  notifications = signal<Notification[]>([]);
  filter = signal<'all' | 'unread' | 'shift' | 'swap' | 'leave'>('all');
  loading = signal(false);
  error = signal<string | null>(null);
  private wsSub: Subscription | null = null;

  filteredNotifications = computed(() => {
    const f = this.filter();
    const all = this.notifications();
    if (f === 'all') return all;
    if (f === 'unread') return all.filter(n => !n.isRead);
    return all.filter(n => n.type === f);
  });

  unreadCount = computed(() => this.notifications().filter(n => !n.isRead).length);

  objectKeys = Object.keys;

  ngOnInit() {
    this.loadNotifications();
    this.wsSub = this.ws.notification$.subscribe((n: WsNotification) => {
      this.notifications.update(list => [{
        id: n.id,
        type: n.type,
        title: n.title,
        message: n.message,
        data: n.data,
        isRead: false,
        createdAt: n.createdAt,
      }, ...list]);
    });
  }

  ngOnDestroy() {
    this.wsSub?.unsubscribe();
  }

  loadNotifications() {
    this.loading.set(true);
    this.error.set(null);
    this.api.get<{ data: Notification[]; total: number }>('/notifications').subscribe({
      next: (res) => {
        this.notifications.set(res.data || []);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.message || 'Bildirimler yüklenemedi');
        this.loading.set(false);
      },
    });
  }

  markAsRead(notification: Notification) {
    if (notification.isRead) return;
    this.api.post(`/notifications/${notification.id}/read`, {}).subscribe({
      error: () => {},
    });
    this.notifications.update(list =>
      list.map(n => n.id === notification.id ? { ...n, isRead: true } : n)
    );
  }

  markAllRead() {
    this.api.post('/notifications/read-all', {}).subscribe({
      error: () => {},
    });
    this.notifications.update(list =>
      list.map(n => ({ ...n, isRead: true }))
    );
  }

  dismissNotification(event: Event, id: string) {
    event.stopPropagation();
    this.notifications.update(list => list.filter(n => n.id !== id));
  }

  clearAll() {
    this.api.post('/notifications/read-all', {}).subscribe({
      error: () => {},
    });
    this.notifications.set([]);
  }

  getTimeAgo(date: string): string {
    const now = new Date();
    const diff = now.getTime() - new Date(date).getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 60) return `${minutes} dk önce`;
    if (hours < 24) return `${hours} sa önce`;
    if (days < 7) return `${days} gün önce`;
    return new Date(date).toLocaleDateString('tr-TR');
  }
}
