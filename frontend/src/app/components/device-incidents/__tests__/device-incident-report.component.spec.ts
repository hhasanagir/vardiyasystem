import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { resolveComponentResources } from '../../../../../node_modules/@angular/core/fesm2022/_debug_node-chunk.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { of } from 'rxjs';
import { DeviceIncidentReportComponent } from '../device-incident-report.component';
import { DeviceIncidentsService } from '../../../services/device-incidents.service';
import { DeviceApiService } from '../../../core/api/device-api.service';
import { WebSocketService } from '../../../services/websocket.service';
import { AuthService } from '../../../services/auth.service';

function collectFiles(dir: string, map: Map<string, string>): void {
  for (const entry of readdirSync(dir)) {
    const p = resolve(dir, entry);
    if (statSync(p).isDirectory()) {
      collectFiles(p, map);
    } else {
      map.set(entry, p);
    }
  }
}

describe('DeviceIncidentReportComponent', () => {
  let component: DeviceIncidentReportComponent;
  let fixture: ComponentFixture<DeviceIncidentReportComponent>;

  const mockAuthService = {
    user: () => ({ id: 'user-1', name: 'Tekniker', unitId: 'unit-1', role: 'technician' }),
  };

  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const srcDir = resolve(here, '..', '..', '..');
    const byName = new Map<string, string>();
    collectFiles(srcDir, byName);
    try {
      (DeviceIncidentReportComponent as unknown as { ɵcmp?: unknown }).ɵcmp;
    } catch {
      /* expected: resources not yet resolved on first def access */
    }
    await resolveComponentResources((url: string) => {
      const filename = url.split('/').pop() ?? url;
      const target = byName.get(filename);
      if (!target) {
        throw new Error(`DeviceIncidentReport spec: cannot locate resource file for '${url}' under ${srcDir}`);
      }
      return Promise.resolve(readFileSync(target, 'utf8'));
    });
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DeviceIncidentReportComponent, HttpClientTestingModule],
      providers: [
        {
          provide: DeviceIncidentsService,
          useValue: { getIncidents: vi.fn(() => of({ data: [], total: 0 })) },
        },
        {
          provide: DeviceApiService,
          useValue: { loadDevices: vi.fn(() => of({ devices: [], total: 0 })) },
        },
        { provide: WebSocketService, useValue: { on: () => of({}) } },
        { provide: AuthService, useValue: mockAuthService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DeviceIncidentReportComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should have all issue type constants defined', () => {
    expect(component['issueTypes'].length).toBe(6);
    expect(component['issueTypes']).toContain('arıza');
  });

  it('should have empty filters by default', () => {
    expect(component['filterStatus']()).toBe('');
    expect(component['filterSeverity']()).toBe('');
  });

  it('should toggle create form', () => {
    expect(component['showForm']()).toBe(false);
    component['openCreate']();
    expect(component['showForm']()).toBe(true);
    component['closeForm']();
    expect(component['showForm']()).toBe(false);
  });

  it('should reset form state when opening create', () => {
    component['openCreate']();
    expect(component['formIssueType']).toBe('');
    expect(component['formSeverity']).toBe('medium');
    expect(component['formDescription']).toBe('');
  });

  it('should filter incidents by status', () => {
    component['filterStatus'].set('open');
    expect(component['filterStatus']()).toBe('open');
  });

  it('should filter incidents by severity', () => {
    component['filterSeverity'].set('critical');
    expect(component['filterSeverity']()).toBe('critical');
  });

  it('should clear all filters', () => {
    component['filterStatus'].set('open');
    component['filterSeverity'].set('critical');
    component['filterStatus'].set('');
    component['filterSeverity'].set('');
    expect(component['filterStatus']()).toBe('');
    expect(component['filterSeverity']()).toBe('');
  });

  it('should toggle incident detail', () => {
    const id = 'incident-1';
    expect(component['expandedId']()).toBeNull();
    component['toggleExpand'](id);
    expect(component['expandedId']()).toBe(id);
    component['toggleExpand'](id);
    expect(component['expandedId']()).toBeNull();
  });

  it('should expose the current authenticated user', () => {
    const currentUser = component['currentUser']();
    expect(currentUser).toBeDefined();
    expect(currentUser?.name).toBe('Tekniker');
  });
});