import { Component, inject, signal, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DeviceStatusService, UnitDeviceWithStatus } from '../../services/device-status.service';

@Component({
  selector: 'app-device-status-quick-update',
  standalone: true,
  imports: [CommonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './device-status-quick-update.component.html',
  styleUrl: './device-status-quick-update.component.scss',
})
export class DeviceStatusQuickUpdateComponent implements OnInit {
  private deviceStatusService = inject(DeviceStatusService);

  protected devices = signal<UnitDeviceWithStatus[]>([]);
  protected updatingDevice = signal<string | null>(null);

  ngOnInit() {
    this.loadDevices();
  }

  protected statusLabel(status: string): string {
    switch (status) {
      case 'active': return 'Aktif';
      case 'maintenance': return 'Bakım';
      case 'fault': return 'Arıza';
      case 'out_of_service': return 'Hizmet Dışı';
      default: return 'Aktif';
    }
  }

  protected refresh() {
    this.loadDevices();
  }

  private loadDevices() {
    this.deviceStatusService.getMyUnitDevices().subscribe({
      next: devices => this.devices.set(devices),
      error: err => console.warn('[DeviceStatus] Failed to load devices:', err),
    });
  }

  protected setStatus(deviceId: string, status: 'active' | 'maintenance' | 'fault' | 'out_of_service') {
    this.updatingDevice.set(deviceId);
    this.deviceStatusService.updateStatus(deviceId, status).subscribe({
      next: () => {
        this.updatingDevice.set(null);
        this.loadDevices();
      },
      error: err => {
        console.warn('[DeviceStatus] Failed to update status:', err);
        this.updatingDevice.set(null);
      },
    });
  }
}
