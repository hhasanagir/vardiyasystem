import { Component, inject, OnInit, OnDestroy, signal, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DeviceIncidentsService, DeviceIncident, CreateDeviceIncidentPayload } from '../../services/device-incidents.service';
import { WebSocketService } from '../../services/websocket.service';
import { AuthService } from '../../services/auth.service';
import { DeviceApiService, Device } from '../../core/api/device-api.service';
import { Subscription } from 'rxjs';

const ISSUE_TYPES = ['arıza', 'bakım ihtiyacı', 'kalibrasyon problemi', 'görüntü kalitesi sorunu', 'cihaz offline', 'servis çağrıldı'] as const;

@Component({
  selector: 'app-device-incident-report',
  standalone: true,
  imports: [CommonModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './device-incident-report.component.html',
  styleUrl: './device-incident-report.component.scss',
})
export class DeviceIncidentReportComponent implements OnInit, OnDestroy {
  private incidentsService = inject(DeviceIncidentsService);
  private wsService = inject(WebSocketService);
  private authService = inject(AuthService);
  private deviceApi = inject(DeviceApiService);

  protected issueTypes = ISSUE_TYPES;
  protected currentUser = this.authService.user;
  protected loading = signal(false);
  protected error = signal<string | null>(null);
  protected incidents = signal<DeviceIncident[]>([]);
  protected expandedId = signal<string | null>(null);
  protected filterStatus = signal('');
  protected filterSeverity = signal('');

  protected showForm = signal(false);
  protected editingIncident = signal<DeviceIncident | null>(null);
  protected saving = signal(false);
  protected formIssueType = '';
  protected formSeverity: 'low' | 'medium' | 'high' | 'critical' = 'medium';
  protected formDescription = '';
  protected formDeviceId = '';
  protected formImageUrl = '';
  protected formError = signal<string | null>(null);
  protected devices = signal<Device[]>([]);

  private wsSub: Subscription | null = null;

  ngOnInit() {
    this.refresh();
    this.loadDevices();
    this.wsSub = this.wsService.on<unknown>('incident:new').subscribe(() => {
      this.refresh();
    });
  }

  ngOnDestroy() {
    if (this.wsSub) this.wsSub.unsubscribe();
  }

  protected refresh() {
    this.loading.set(true);
    this.error.set(null);

    const params: Record<string, string> = {};
    if (this.filterStatus()) params['status'] = this.filterStatus();
    if (this.filterSeverity()) params['severity'] = this.filterSeverity();

    this.incidentsService.getIncidents(params).subscribe({
      next: (res) => {
        this.incidents.set(res.data);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message || 'Kayıtlar yüklenemedi');
        this.loading.set(false);
      },
    });
  }

  private loadDevices() {
    this.deviceApi.loadDevices().subscribe({
      next: (res) => this.devices.set(res.devices),
      error: () => {
        this.devices.set([]);
      },
    });
  }

  protected toggleExpand(id: string) {
    this.expandedId.set(this.expandedId() === id ? null : id);
  }

  protected quickStatus(incident: DeviceIncident, status: string) {
    this.incidentsService.updateStatus(incident.id, status).subscribe({
      next: () => this.refresh(),
      error: (err) => {
        this.error.set('Durum güncellenemedi: ' + (err?.error?.message || err?.message || 'Bilinmeyen hata'));
      },
    });
  }

  protected openCreate() {
    this.editingIncident.set(null);
    this.formIssueType = '';
    this.formSeverity = 'medium';
    this.formDescription = '';
    this.formDeviceId = '';
    this.formImageUrl = '';
    this.formError.set(null);
    this.showForm.set(true);
  }

  protected openEdit(incident: DeviceIncident) {
    this.editingIncident.set(incident);
    this.formIssueType = incident.issueType;
    this.formSeverity = incident.severity;
    this.formDescription = incident.description;
    this.formDeviceId = incident.deviceId || '';
    this.formImageUrl = incident.imageUrl || '';
    this.formError.set(null);
    this.showForm.set(true);
  }

  protected closeForm() {
    this.showForm.set(false);
    this.editingIncident.set(null);
    this.formError.set(null);
  }

  protected saveIncident() {
    this.formError.set(null);
    if (!this.formIssueType || !this.formDescription.trim()) {
      this.formError.set('Arıza türü ve açıklama zorunludur');
      return;
    }

    this.saving.set(true);
    const edit = this.editingIncident();

    if (edit) {
      this.incidentsService.updateIncident(edit.id, {
        issueType: this.formIssueType,
        severity: this.formSeverity,
        description: this.formDescription.trim(),
        imageUrl: this.formImageUrl || undefined,
      }).subscribe({
        next: () => {
          this.saving.set(false);
          this.closeForm();
          this.refresh();
        },
        error: (err) => {
          this.saving.set(false);
          this.formError.set(err.message || 'Kayıt güncellenemedi');
        },
      });
    } else {
      const user = this.currentUser();
      const payload: CreateDeviceIncidentPayload = {
        unitId: user?.unitId || '',
        issueType: this.formIssueType,
        severity: this.formSeverity,
        description: this.formDescription.trim(),
      };
      if (this.formDeviceId) payload.deviceId = this.formDeviceId;
      if (this.formImageUrl) payload.imageUrl = this.formImageUrl;

      if (!payload.unitId) {
        this.formError.set('Birim bilgisi bulunamadı');
        this.saving.set(false);
        return;
      }

      this.incidentsService.createIncident(payload).subscribe({
        next: () => {
          this.saving.set(false);
          this.closeForm();
          this.refresh();
        },
        error: (err) => {
          this.saving.set(false);
          this.formError.set(err.message || 'Kayıt oluşturulamadı');
        },
      });
    }
  }

  protected formatDate(dateStr: string): string {
    const d = new Date(dateStr);
    return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  protected getIssueLabel(type: string): string {
    const map: Record<string, string> = {
      arıza: 'Arıza',
      'bakım ihtiyacı': 'Bakım İhtiyacı',
      'kalibrasyon problemi': 'Kalibrasyon Problemi',
      'görüntü kalitesi sorunu': 'Görüntü Kalitesi Sorunu',
      'cihaz offline': 'Cihaz Offline',
      'servis çağrıldı': 'Servis Çağrıldı',
    };
    return map[type] || type;
  }

  protected getSeverityLabel(sev: string): string {
    const map: Record<string, string> = { low: 'Düşük', medium: 'Orta', high: 'Yüksek', critical: 'Kritik' };
    return map[sev] || sev;
  }

  protected getStatusLabel(status: string): string {
    const map: Record<string, string> = { open: 'Açık', in_progress: 'İşlemde', resolved: 'Çözüldü', closed: 'Kapatıldı' };
    return map[status] || status;
  }
}
