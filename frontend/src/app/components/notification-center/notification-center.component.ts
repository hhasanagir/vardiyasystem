import { Component, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NotificationCenterService } from '../../services/notification-center.service';
import { NotificationRecipientInfo } from '../../services/notifications-api.service';
import { AuthService } from '../../services/auth.service';

type FilterTab = 'all' | 'unread' | string;

@Component({
  selector: 'app-notification-center',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notification-center.component.html',
  styleUrl: './notification-center.component.scss',
})
export class NotificationCenterComponent implements OnInit {
  service = inject(NotificationCenterService);
  private auth = inject(AuthService);

  activeTab = signal<FilterTab>('all');
  selectedType = signal('');
  deletingId = signal<string | null>(null);

  readonly filterTabs = [
    { key: 'all' as FilterTab, label: 'Tümü' },
    { key: 'unread' as FilterTab, label: 'Okunmamış' },
  ];

  readonly notifTypes = [
    { value: 'SCHEDULE_CHANGED', label: 'Vardiya Değişikliği' },
    { value: 'SCHEDULE_APPROVED', label: 'Vardiya Onayı' },
    { value: 'SCHEDULE_REJECTED', label: 'Vardiya Reddi' },
    { value: 'SHIFT_SWAP_REQUESTED', label: 'Değişim Talebi' },
    { value: 'SHIFT_SWAP_APPROVED', label: 'Değişim Onayı' },
    { value: 'SHIFT_SWAP_REJECTED', label: 'Değişim Reddi' },
    { value: 'TRAINING_ASSIGNED', label: 'Eğitim Ataması' },
    { value: 'TRAINING_EXPIRING', label: 'Eğitim Süresi Doluyor' },
    { value: 'TRAINING_EXPIRED', label: 'Eğitim Süresi Doldu' },
    { value: 'CERTIFICATION_EXPIRING', label: 'Sertifika Süresi Doluyor' },
    { value: 'CERTIFICATION_EXPIRED', label: 'Sertifika Süresi Doldu' },
    { value: 'DEVICE_INCIDENT', label: 'Cihaz Arızası' },
    { value: 'DEVICE_INCIDENT_CRITICAL', label: 'Kritik Arıza' },
    { value: 'SYSTEM_ANNOUNCEMENT', label: 'Duyuru' },
    { value: 'ROLE_ASSIGNED', label: 'Rol Ataması' },
    { value: 'PERMISSION_CHANGED', label: 'Yetki Değişikliği' },
    { value: 'ATTENDANCE_ALERT', label: 'Devamsızlık Uyarısı' },
    { value: 'EMERGENCY_ALERT', label: 'Acil Durum' },
    { value: 'CLOCK_IN_REMINDER', label: 'Giriş Hatırlatıcısı' },
    { value: 'SCHEDULE_REMINDER', label: 'Vardiya Hatırlatıcısı' },
  ];

  ngOnInit(): void {
    this.service.loadNotifications();
    this.service.loadPreferences();
  }

  setFilter(key: FilterTab): void {
    this.activeTab.set(key);
    if (key === 'all') this.service.setFilterRead(undefined);
    else if (key === 'unread') this.service.setFilterRead(false);
    else this.service.setFilterType(key);
  }

  filterByType(type: string): void {
    this.selectedType.set(type);
    this.service.setFilterType(type || undefined);
  }

  typeLabel(type: string): string {
    return this.notifTypes.find(t => t.value === type)?.label || type;
  }

  priorityLabel(p: string): string {
    const labels: Record<string, string> = { LOW: 'Düşük', NORMAL: 'Normal', HIGH: 'Yüksek', CRITICAL: 'Kritik' };
    return labels[p] || p;
  }

  timeAgo(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'şimdi';
    if (mins < 60) return `${mins} dk önce`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} sa önce`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days} gün önce`;
    return new Date(dateStr).toLocaleDateString('tr-TR');
  }

  confirmDelete(item: NotificationRecipientInfo): void {
    this.deletingId.set(item.id);
  }

  cancelDelete(): void {
    this.deletingId.set(null);
  }

  doDelete(): void {
    const id = this.deletingId();
    if (id) {
      this.service.delete(id);
      this.deletingId.set(null);
    }
  }
}
