import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { resolveComponentResources } from '../../../../../node_modules/@angular/core/fesm2022/_debug_node-chunk.mjs';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { of } from 'rxjs';
import { FirevibeScheduleComponent } from '../firevibe-schedule.component';
import type { ScheduleResponse } from '../../../services/schedule.service';
import { ScheduleService } from '../../../services/schedule.service';
import { EmployeeService } from '../../../services/employee.service';
import { DeviceStatusService } from '../../../services/device-status.service';
import { NotificationService } from '../../../services/notification.service';
import { AuthService } from '../../../services/auth.service';
import type { Employee } from '../../../domain/models';

/**
 * Wave 1 extract — the summary strip now lives in `FirevibeSummaryComponent`.
 * This locks the data contract that feeds it: the parent's `summary()` computed
 * must keep deriving the same ten KPI values from a loaded schedule.
 */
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

const schedule: ScheduleResponse = {
  id: 'sched-1',
  unit: 'mr',
  month: 5,
  year: 2026,
  status: 'draft',
  version: 1,
  devices: [{ id: 'd1', code: 'D1', name: 'Cihaz 1', mode: 'shift', workDays: [1, 2, 3, 4, 5] }],
  deviceShiftConfig: [
    {
      deviceId: 'd1',
      shifts: [
        { id: 'sh1', type: 'day', startTime: '08:00', endTime: '16:00', name: 'Gündüz', personnelType: null, blockId: null, optionalOnWeekends: false, optionalOnHolidays: false, isMaster: false },
        { id: 'sh2', type: 'night', startTime: '00:00', endTime: '08:00', name: 'Gece', personnelType: null, blockId: null, optionalOnWeekends: false, optionalOnHolidays: false, isMaster: false },
        { id: 'sh3', type: 'evening', startTime: '16:00', endTime: '00:00', name: 'İkindi', personnelType: null, blockId: null, optionalOnWeekends: false, optionalOnHolidays: false, isMaster: false },
      ],
    },
  ],
  assignments: [
    { id: 'a1', deviceId: 'd1', personnelId: 'p1', date: '2026-05-01', shiftType: 'day', startTime: '08:00', endTime: '16:00', isConfirmed: true },
    { id: 'a2', deviceId: 'd1', personnelId: 'p1', date: '2026-05-10', shiftType: 'night', startTime: '00:00', endTime: '08:00', isConfirmed: true },
    { id: 'a3', deviceId: 'd1', personnelId: 'p2', date: '2026-05-10', shiftType: 'evening', startTime: '16:00', endTime: '00:00', isConfirmed: true },
    // Same person + date as a2 → exactly one conflict.
    { id: 'a4', deviceId: 'd1', personnelId: 'p1', date: '2026-05-10', shiftType: 'day', startTime: '08:00', endTime: '16:00', isConfirmed: true },
  ],
  createdBy: null,
  createdAt: null,
  updatedAt: null,
};

const EMPLOYEES: Employee[] = [
  { id: 'p1', name: 'Personel 1', role: 'technician', employmentStatus: 'on_leave' },
  { id: 'p2', name: 'Personel 2', role: 'technician', employmentStatus: 'sick' },
];

describe('FirevibeScheduleComponent summary data contract', () => {
  let component: FirevibeScheduleComponent;

  beforeAll(async () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const srcDir = resolve(here, '..', '..', '..', '..');
    const byName = new Map<string, string>();
    collectFiles(srcDir, byName);
    try {
      (FirevibeScheduleComponent as unknown as { ɵcmp?: unknown }).ɵcmp;
    } catch {
      /* expected: resources not yet resolved on first def access */
    }
    await resolveComponentResources((url: string) => {
      const filename = url.split('/').pop() ?? url;
      const target = byName.get(filename);
      if (!target) {
        throw new Error(`Firevibe summary-data spec: cannot locate resource file for '${url}' under ${srcDir}`);
      }
      return Promise.resolve(readFileSync(target, 'utf8'));
    });
  });

  beforeEach(async () => {
    TestBed.overrideComponent(FirevibeScheduleComponent, {
      set: { template: '<div></div>', styleUrls: [], styles: [] },
    });
    await TestBed.configureTestingModule({
      imports: [FirevibeScheduleComponent],
      providers: [
        {
          provide: ScheduleService,
          useValue: {
            loadScheduleByUnit: () => of(schedule),
            getShiftOverrides: () => of([]),
          },
        },
        { provide: EmployeeService, useValue: { getAll: () => of(EMPLOYEES) } },
        { provide: DeviceStatusService, useValue: { getMyUnitDevices: () => of([]) } },
        { provide: NotificationService, useValue: { info: () => {}, success: () => {}, error: () => {}, warning: () => {} } },
        { provide: AuthService, useValue: { user: () => ({ id: 'u1', role: 'supervisor' as const, unitId: 'mr' }) } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      ],
    }).compileComponents();

    component = TestBed.createComponent(FirevibeScheduleComponent).componentInstance;
    component.unit.set('mr');
    component.month.set(5);
    component.year.set(2026);
    component.viewState.set({ status: 'success', schedule });
    component.employees.set(new Map(EMPLOYEES.map((e) => [e.id, e])));
    component.overtimeFlags.set(new Set(['a1']));
  });

  it('derives slot, coverage and assignment KPIs from the schedule', () => {
    const s = component.summary();

    expect(s.slots).toBe(93); // 1 device x 3 shifts x 31 days (May 2026)
    expect(s.assigned).toBe(4);
    expect(s.unassigned).toBe(89);
    expect(s.coverage).toBe(4); // round(4 / 93 * 100)
  });

  it('derives conflict, leave, sick-report and holiday KPIs', () => {
    const s = component.summary();

    expect(s.conflicts).toBe(1);
    expect(s.leave).toBe(3); // all three p1 assignments
    expect(s.report).toBe(1); // p2 is sick
    expect(s.holiday).toBe(2); // 1 May + 19 May 2026
  });

  it('derives shift-type and overtime KPIs', () => {
    const s = component.summary();

    expect(s.dayShifts).toBe(2);
    expect(s.nightDuties).toBe(1);
    expect(s.eveningShifts).toBe(1);
    expect(s.overtime).toBe(1);
  });

  it('returns an all-zero summary when the schedule is not loaded', () => {
    component.viewState.set({ status: 'loading' });

    expect(component.summary()).toEqual({
      slots: 0,
      assigned: 0,
      unassigned: 0,
      coverage: 0,
      conflicts: 0,
      leave: 0,
      holiday: 0,
      nightDuties: 0,
      dayShifts: 0,
      eveningShifts: 0,
      overtime: 0,
      report: 0,
    });
  });
});
