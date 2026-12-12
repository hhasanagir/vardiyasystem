export type ScheduleStatus = 'draft' | 'generated' | 'validated' | 'under_review' | 'approved' | 'published' | 'archived' | 'rejected';

export type AssignmentKind = 'device' | 'person';
export type AssignmentSource = 'manual' | 'auto-generated' | 'override' | 'swap' | 'template' | 'import';

export interface Schedule {
  id: string;
  unitId: string;
  month: number;
  year: number;
  status: ScheduleStatus;
  version: number;
  createdById: string | null;
  publishedAt: string | null;
  assignments: AssignmentDTO[];
  approvalData: ApprovalData | null;
}

export interface AssignmentDTO {
  id: string;
  scheduleId: string;
  personnelId: string;
  personnelName?: string;
  deviceId: string | null;
  deviceCode?: string | null;
  unitId: string | null;
  personnelGroupId: string | null;
  shiftTemplateId: string | null;
  kind: AssignmentKind;
  source: AssignmentSource;
  date: string;
  shiftType: string;
  startTime: string;
  endTime: string;
  personnelType: string;
  isConfirmed: boolean;
  overrideReason: string | null;
  overriddenBy: string | null;
  overriddenAt: string | null;
}

/**
 * Minimal active-personnel projection used to seed the schedule grid. The plan
 * only knows people that already have an assignment; the roster fills the gaps
 * so a supervisor can quick-assign into an empty cell.
 */
export interface RosterMember {
  id: string;
  name: string;
  role: string;
  groupId: string | null;
}

export type LeaveRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type LeaveRequestType =
  | 'ANNUAL'
  | 'SICK'
  | 'UNPAID'
  | 'MATERNITY'
  | 'PATERNITY'
  | 'COMPASSIONATE';

/**
 * Approved leave rows are a read-only overlay on the schedule grid. They never
 * create or move assignments; they only explain why a cell is unavailable.
 */
export interface LeaveRequestDTO {
  id: string;
  personnelId: string;
  personnelName: string;
  unit: string;
  type: LeaveRequestType;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: LeaveRequestStatus;
  submittedAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ApprovalData {
  submittedBy: string | null;
  submittedAt: string | null;
  submittedComment: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  approvalComment: string | null;
  rejectedBy: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  archivedBy: string | null;
  archivedAt: string | null;
}

export interface VersionSnapshot {
  id: string;
  scheduleId: string;
  version: number;
  status: ScheduleStatus;
  data: {
    assignments: SnapshotAssignment[];
    approvalData: ApprovalData | null;
    metadata: SnapshotMetadata;
  };
  createdById: string | null;
  createdAt: string;
  comment: string | null;
}

export interface SnapshotAssignment {
  id: string;
  personnelId: string;
  personnelName: string;
  deviceId: string | null;
  deviceCode: string | null;
  unitId: string | null;
  personnelGroupId: string | null;
  shiftTemplateId: string | null;
  kind: string;
  date: string;
  shiftType: string;
  startTime: string;
  endTime: string;
  personnelType: string;
  isConfirmed: boolean;
}

export interface SnapshotMetadata {
  totalAssignments: number;
  totalWorkingDays: number;
  personnelCount: number;
  deviceCount: number;
  coveragePercent: number;
  generatedAt?: string;
  algorithm?: string;
  seed?: number;
  score?: number;
}

export interface VersionDiff {
  fromVersion: number;
  toVersion: number;
  added: SnapshotAssignment[];
  removed: SnapshotAssignment[];
  modified: VersionDiffModified[];
  totalChanges: number;
}

export interface VersionDiffModified {
  assignmentId: string;
  personnelName: string;
  date: string;
  field: string;
  oldValue: string;
  newValue: string;
}
