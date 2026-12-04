import { Component, signal, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { SafeHtmlPipe } from '../../shared/pipes/safe-html.pipe';
import { AuthService } from '../../services/auth.service';

interface QuickAction {
  id: string;
  label: string;
  icon: string;
  route: string;
  roles: string[];
}

@Component({
  selector: 'app-quick-actions',
  standalone: true,
  imports: [SafeHtmlPipe],
  templateUrl: './quick-actions.component.html',
  styleUrl: './quick-actions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuickActionsComponent {
  private router = inject(Router);
  private auth = inject(AuthService);

  readonly open = signal(false);

  private actions: QuickAction[] = [
    { id: 'new-incident', label: 'Arıza Bildir', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>', route: '/app/device-incidents', roles: ['technician', 'assistant_technician', 'senior_technician', 'supervisor', 'medical_engineer', 'hospital_admin'] },
    { id: 'swap-request', label: 'Vardiya Takas Talebi', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 014-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 01-4 4H3"/></svg>', route: '/app/swap-requests', roles: ['technician', 'assistant_technician', 'senior_technician', 'supervisor', 'medical_engineer'] },
    { id: 'leave-request', label: 'İzin Talebi', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>', route: '/app/leave-management', roles: ['technician', 'assistant_technician', 'senior_technician', 'supervisor', 'hospital_admin'] },
    { id: 'new-employee', label: 'Personel Ekle', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>', route: '/app/employees', roles: ['supervisor', 'hospital_admin'] },
    { id: 'handover', label: 'Devir Teslim Notu', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>', route: '/app/handover-notes', roles: ['technician', 'assistant_technician', 'senior_technician', 'supervisor', 'medical_engineer'] },
  ];

  readonly filteredActions = () => {
    const user = this.auth.user();
    const role = user?.role || 'staff';
    return this.actions.filter(a => a.roles.includes(role));
  };

  execute(action: QuickAction): void {
    this.open.set(false);
    this.router.navigateByUrl(action.route);
  }
}
