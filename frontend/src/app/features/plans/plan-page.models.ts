import type { ShiftAssignment } from '../../domain/models';
import type { ScheduleResponse } from '../../services/schedule.service';

export type ViewState =
  | { status: 'loading' }
  | { status: 'success'; schedule: ScheduleResponse }
  | { status: 'empty'; reason?: string; hasDevices?: boolean }
  | { status: 'error'; message: string; code: number; endpoint?: string };

/** A validation problem surfaced in the schedule alert banner. */
export interface ValidationWarning {
  type: string;
  message: string;
  severity: 'warning' | 'error';
  date?: string;
  deviceId?: string;
  shiftType?: string;
  alertKey: string;
}

export interface DayColumn {
  date: Date;
  dateStr: string;
  dayNumber: number;
  dayName: string;
  dayNum: number;
  isWeekend: boolean;
  isHoliday: boolean;
  holidayName?: string;
  holidayType?: string;
  isToday: boolean;
}

export interface DeviceShiftInfo {
  type: string;
  startTime: string;
  endTime: string;
  name: string;
  personnelType: string | null;
}

/** Assignment fields the plan page reads for unit-specific KPI/tooltip metadata. */
export type PlanAssignment = Omit<ShiftAssignment, 'status'> & {
  status?: ShiftAssignment['status'] | 'delayed';
  protocol?: string;
  contrastRequired?: boolean;
  equipment?: string;
  location?: string;
  prepStatus?: string;
  isotope?: string;
  waitTime?: string;
};

export interface DeviceInfo {
  id: string;
  code: string;
  name: string;
  mode: 'vardiya' | 'polyclinic';
  tripleShift: boolean;
  shifts: DeviceShiftInfo[];
}

export interface DragAssignment {
  deviceId: string;
  date: string;
  shiftType: string;
  personnelId?: string;
  personnelName?: string;
  personnelType?: string | null;
}

export interface DragState {
  isDragging: boolean;
  sourceAssignment: DragAssignment | null;
  targetSlot: { deviceId: string; date: string; shiftType: string } | null;
  isValid: boolean;
}

export interface UnitPlanConfig {
  accentColor: string;
  metricDefs: Array<{
    key: string;
    label: string;
    calc: (assignments: PlanAssignment[], devices: number, vs: ScheduleResponse) => number;
    formatter?: (v: number) => string;
  }>;
  tooltipExtraFields: Array<{ key: string; label: string; get: (a: PlanAssignment) => string }>;
  legendItems: Array<{ label: string; cssClass: string }>;
  onboardingHint: string;
  compactLayout: boolean;
}
