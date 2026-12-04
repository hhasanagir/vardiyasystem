import { Component, signal, computed, inject, ChangeDetectionStrategy, effect } from '@angular/core';
import { Router, RouterOutlet, RouterLink, NavigationEnd } from '@angular/router';
import { filter } from 'rxjs/operators';
import { toSignal } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth.service';
import { RbacService } from '../../services/rbac.service';
import { ThemeService } from '../../core/services/theme.service';
import { SearchPaletteComponent } from '../../ui/search-palette/search-palette.component';
import { QuickActionsComponent } from '../../ui/quick-actions/quick-actions.component';
import { trigger, transition, style, query, group, animate } from '@angular/animations';
import { SafeHtmlPipe } from '../../shared/pipes/safe-html.pipe';
import { getRoleLabel, hasMinRole } from '../../shared/utils/role-hierarchy';

export const routeAnimations = trigger('routeAnimations', [
  transition('* <=> *', [
    style({ position: 'relative' }),
    query(':enter, :leave', [style({ position: 'absolute', top: 0, left: 0, width: '100%' })], { optional: true }),
    group([
      query(':leave', [animate('200ms ease-out', style({ opacity: 0, transform: 'translateY(-8px)' }))], { optional: true }),
      query(':enter', [style({ opacity: 0, transform: 'translateY(8px)' }), animate('300ms ease-out', style({ opacity: 1, transform: 'translateY(0)' }))], { optional: true }),
    ]),
  ]),
]);

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, CommonModule, SearchPaletteComponent, QuickActionsComponent, SafeHtmlPipe],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss',
  animations: [routeAnimations],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent {
  private router = inject(Router);
  private auth = inject(AuthService);
  private rbac = inject(RbacService);
  readonly theme = inject(ThemeService);

  readonly sidebarExpanded = signal(true);
  readonly mobileSidebarOpen = signal(false);
  readonly profileOpen = signal(false);

  readonly fieldSupervisorUnitType = signal<string | undefined>(undefined);

  readonly user = computed(() => this.auth.user());
  readonly userRoleLabel = computed(() => getRoleLabel(this.user()?.role || ''));
  readonly userInitials = computed(() => {
    const u = this.user();
    if (!u?.name) return '?';
    return u.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  });

  readonly isMobile = signal(false);

  /** Route-guard-consistent visibility for supervisor-surface nav items (FE threshold: field_supervisor=450). */
  readonly hasSupervisorSurfaces = computed(() => hasMinRole(this.user()?.role || '', 'field_supervisor'));

  readonly isFieldSupervisor = computed(() => {
    return this.user()?.role === 'field_supervisor' || this.rbac.isFieldSupervisor();
  });

  private readonly activeRouteEvent = toSignal(
    this.router.events.pipe(
      filter(e => e instanceof NavigationEnd),
    ),
  );
  readonly activeRoute = computed(() => (this.activeRouteEvent()?.url) || this.router.url);

  readonly activeUnit = computed(() => {
    const route = this.activeRoute();
    const unitMap: Record<string, string> = {
      'mr-plan': 'mr', 'bt-plan': 'bt', 'rontgen-plan': 'rontgen',
      'nukleer-tip-plan': 'nukleer', 'onkoloji-plan': 'onkoloji',
      'supervizor-plan': 'supervizor',
    };
    return unitMap[route.split('/').pop() || ''] || '';
  });

  private readonly allUnits = [
    { id: 'mr', label: 'MR', route: '/app/mr-plan', color: '#3b82f6', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>' },
    { id: 'bt', label: 'BT', route: '/app/bt-plan', color: '#14b8a6', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>' },
    { id: 'rontgen', label: 'Röntgen', route: '/app/rontgen-plan', color: '#f97316', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg>' },
    { id: 'nukleer', label: 'Nükleer Tıp', route: '/app/nukleer-tip-plan', color: '#22c55e', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>' },
    { id: 'onkoloji', label: 'Radyasyon Onkolojisi', route: '/app/onkoloji-plan', color: '#ec4899', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M12 2v20M2 12h20"/></svg>' },
    { id: 'supervizor', label: 'Süpervizör', route: '/app/supervizor-plan', color: '#8b5cf6', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>' },
  ];

  /** Sidebar unit links, role-aware: a field supervisor sees only their own unit. */
  readonly units = computed(() => {
    if (!this.isFieldSupervisor()) return this.allUnits;
    const ownType = this.fieldSupervisorUnitType();
    if (!ownType) return [];
    return this.allUnits.filter(u => u.id === ownType);
  });

  readonly mainNav = computed(() => [
    { id: 'dashboard', label: 'Kontrol Paneli', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="4"/><rect x="14" y="10" width="7" height="11"/><rect x="3" y="13" width="7" height="8"/></svg>', route: '/app/dashboard', visible: true, badge: '' },
    { id: 'my-day', label: 'Bugünkü Vardiyam', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>', route: '/app/my-day', visible: true, badge: '' },
    { id: 'duty-roster', label: 'Nöbetçi Listesi', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="14" x2="8" y2="18"/><line x1="12" y1="14" x2="12" y2="18"/><line x1="16" y1="14" x2="16" y2="18"/></svg>', route: '/app/duty-roster', visible: true, badge: '' },
    { id: 'employees', label: 'Personel', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/></svg>', route: '/app/employees', visible: true, badge: '' },
    { id: 'reports', label: 'Raporlar', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>', route: '/app/reports', visible: true, badge: '' },
    { id: 'settings', label: 'Ayarlar', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/></svg>', route: '/app/settings', visible: true, badge: '' },
    { id: 'ops-center', label: 'Operasyon Merkezi', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/></svg>', route: '/app/supervisor-center', visible: this.hasSupervisorSurfaces(), badge: '' },
    { id: 'section-enterprise', label: 'Isletme', icon: '', route: '', visible: this.hasSupervisorSurfaces(), badge: '', isSection: true },
    { id: 'assets', label: 'Cihaz Yönetimi', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>', route: '/app/assets', visible: this.hasSupervisorSurfaces(), badge: '' },
    { id: 'enterprise-biomedical', label: 'Biyomedikal', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M22 12h-4l-3 9L9 3l-3 9H2"/></svg>', route: '/app/enterprise/biomedical', visible: this.hasSupervisorSurfaces(), badge: '' },
    { id: 'enterprise-consumables', label: 'Sarf Malzeme', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>', route: '/app/enterprise/consumables', visible: this.hasSupervisorSurfaces(), badge: '' },
    { id: 'enterprise-procurement', label: 'Satın Alma', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6"/></svg>', route: '/app/enterprise/procurement', visible: this.hasSupervisorSurfaces(), badge: '' },
    { id: 'enterprise-contracts', label: 'Sözleşmeler', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>', route: '/app/enterprise/contracts', visible: this.hasSupervisorSurfaces(), badge: '' },
    { id: 'enterprise-suppliers', label: 'Tedarikçiler', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M16 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M20 8v6"/><path d="M23 11h-6"/></svg>', route: '/app/enterprise/suppliers', visible: this.hasSupervisorSurfaces(), badge: '' },
    { id: 'enterprise-quality', label: 'Kalite', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>', route: '/app/enterprise/quality', visible: this.hasSupervisorSurfaces(), badge: '' },
    { id: 'enterprise-radiation', label: 'Radyasyon Güv.', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/></svg>', route: '/app/enterprise/radiation-safety', visible: this.hasSupervisorSurfaces(), badge: '' },
    { id: 'enterprise-inventory', label: 'Envanter', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 002 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>', route: '/app/enterprise/inventory', visible: this.hasSupervisorSurfaces(), badge: '' },
  ]);

  readonly bottomNav = computed(() => [
    { id: 'dashboard', label: 'Panel', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="4"/><rect x="14" y="10" width="7" height="11"/><rect x="3" y="13" width="7" height="8"/></svg>', route: '/app/dashboard' },
    { id: 'my-day', label: 'Bugün', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/></svg>', route: '/app/my-day' },
    { id: 'employees', label: 'Personel', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>', route: '/app/employees' },
    { id: 'notifications', label: 'Bildirim', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 01-3.46 0"/></svg>', route: '/app/notifications' },
    { id: 'reports', label: 'Raporlar', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="20" height="20"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>', route: '/app/reports' },
  ]);

  constructor() {
    const mq = window.matchMedia('(max-width: 768px)');
    this.isMobile.set(mq.matches);
    mq.addEventListener('change', e => this.isMobile.set(e.matches));

    this.rbac.ensureLoaded().then(() => {
      if (this.rbac.isFieldSupervisor()) {
        this.rbac.getFieldSupervisorUnitType().then(t => this.fieldSupervisorUnitType.set(t));
      }
    });

    effect(() => {
      if (!this.isMobile()) this.mobileSidebarOpen.set(false);
    });
  }

  getAnimationState(): string {
    return this.activeRoute();
  }

  toggleSidebar(): void {
    this.sidebarExpanded.update(v => !v);
  }

  logout(): void {
    this.auth.logout();
  }
}
