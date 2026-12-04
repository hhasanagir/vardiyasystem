import { describe, it, expect } from 'vitest';
import {
  SCHEDULE_APPROVER_ROLE_NAMES,
  hasScheduleApproverRole,
  canUseApprovalAction,
} from '../schedule-approval';

describe('schedule approval role gating', () => {
  it('accepts the canonical approver roles', () => {
    for (const role of SCHEDULE_APPROVER_ROLE_NAMES) {
      expect(hasScheduleApproverRole([role])).toBe(true);
    }
  });

  it('rejects operational roles the backend will not let approve', () => {
    for (const role of ['SUPERVISOR', 'CHIEF_TECHNICIAN', 'PROJECT_MANAGER', 'FIELD_SUPERVISOR']) {
      expect(hasScheduleApproverRole([role])).toBe(false);
    }
  });

  it('accepts an approver role when combined with other roles', () => {
    expect(hasScheduleApproverRole(['SUPERVISOR', 'IMAGING_DIRECTOR'])).toBe(true);
  });

  it('requires both the permission and an approver role', () => {
    expect(canUseApprovalAction(true, ['IMAGING_DIRECTOR'])).toBe(true);
    expect(canUseApprovalAction(false, ['IMAGING_DIRECTOR'])).toBe(false);
    expect(canUseApprovalAction(true, ['SUPERVISOR'])).toBe(false);
    expect(canUseApprovalAction(true, [])).toBe(false);
  });
});
