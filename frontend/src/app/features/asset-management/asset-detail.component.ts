import { Component, OnInit, inject, ChangeDetectionStrategy, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule, Router } from '@angular/router';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TooltipModule } from 'primeng/tooltip';
import { TableModule } from 'primeng/table';
import { TabsModule } from 'primeng/tabs';
import { MessageService } from 'primeng/api';
import { AssetService } from './services/asset.service';
import type { AssetDetail } from './models/asset.models';

@Component({
  selector: 'app-asset-detail',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, RouterModule,
    CardModule, ButtonModule, TagModule, ToastModule,
    ProgressSpinnerModule, TooltipModule, TableModule, TabsModule,
  ],
  providers: [MessageService],
  templateUrl: './asset-detail.component.html',
  styleUrl: './asset-detail.component.scss',
})
export class AssetDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly assetService = inject(AssetService);
  private readonly messageService = inject(MessageService);

  readonly asset = this.assetService.selectedAsset;
  readonly isLoading = this.assetService.isLoading;
  readonly qrResult = this.assetService.qrResult;
  readonly qrGenerating = signal(false);
  readonly activeTab = signal<string>('info');

  onTabChange(value: string | number | undefined): void {
    this.activeTab.set(value != null ? String(value) : 'info');
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadAsset(id);
    }
  }

  loadAsset(id: string): void {
    this.assetService.getAssetDetail(id).subscribe({
      error: () => this.messageService.add({ severity: 'error', summary: 'Hata', detail: 'Cihaz detayı yüklenemedi', life: 3000 }),
    });
  }

  generateQR(): void {
    const a = this.asset();
    if (!a) return;
    this.qrGenerating.set(true);
    this.assetService.generateQR(a.id).subscribe({
      next: () => this.messageService.add({ severity: 'success', summary: 'Başarılı', detail: 'QR kod oluşturuldu', life: 3000 }),
      error: () => this.messageService.add({ severity: 'error', summary: 'Hata', detail: 'QR kod oluşturulamadı', life: 3000 }),
      complete: () => this.qrGenerating.set(false),
    });
  }

  copyQR(qrCode: string): void {
    navigator.clipboard.writeText(qrCode).then(() => {
      this.messageService.add({ severity: 'success', summary: 'Kopyalandı', detail: 'QR kod panoya kopyalandı', life: 2000 });
    });
  }

  goBack(): void {
    this.router.navigate(['/app/assets']);
  }

  onEdit(): void {
    const a = this.asset();
    if (a) {
      this.messageService.add({ severity: 'info', summary: 'Bilgi', detail: `${a.name} düzenleniyor`, life: 3000 });
    }
  }

  getStatusSeverity(status: string): 'success' | 'warn' | 'danger' | 'info' | 'secondary' | 'contrast' {
    switch (status) {
      case 'active': return 'success';
      case 'under_maintenance': return 'warn';
      case 'fault': return 'danger';
      case 'out_of_service': return 'secondary';
      case 'calibration_due': return 'warn';
      case 'warranty_expired': return 'danger';
      default: return 'info';
    }
  }

  getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
      active: 'Aktif', under_maintenance: 'Bakımda', fault: 'Arızalı',
      out_of_service: 'Hizmet Dışı', calibration_due: 'Kalibrasyon Gerekli',
      warranty_expired: 'Garanti Süresi Doldu', inactive: 'Pasif',
      stored: 'Depoda', retired: 'Emekli', disposed: 'Atıldı',
    };
    return labels[status] || status;
  }

  getCategoryLabel(cat: string): string {
    const labels: Record<string, string> = {
      mr: 'MR', bt: 'BT', rontgen: 'Röntgen', ultrason: 'Ultrason',
      mamografi: 'Mamografi', anjiyografi: 'Anjiyografi', radyoterapi: 'Radyoterapi',
      nukleer_tip: 'Nükleer Tıp', kemik_dansitometre: 'Kemik Dansitometre',
      bilgisayar: 'Bilgisayar', ekipman: 'Ekipman', other: 'Diğer',
    };
    return labels[cat] || cat;
  }

  getWarrantyStatusLabel(a: AssetDetail): string {
    if (!a.warrantyEnd) { return 'Garanti Yok'; }
    const end = new Date(a.warrantyEnd);
    const now = new Date();
    const daysLeft = Math.floor((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    if (daysLeft < 0) { return 'Süresi Doldu'; }
    if (daysLeft <= 90) { return daysLeft + ' gün kaldı'; }
    return 'Aktif';
  }
}
