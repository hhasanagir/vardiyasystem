import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../core/api/api.service';

export interface Skill {
  id: string;
  name: string;
  category: string;
  description: string | null;
  isActive: boolean;
  _count?: { personnelSkills: number };
}

export interface PersonnelSkillAssignment {
  id: string;
  personnelId: string;
  skillId: string;
  certificationLevel: string;
  expiresAt: string | null;
  certifiedAt: string | null;
  isActive: boolean;
  skill: Skill;
  personnel?: { id: string; name: string; role: string; unitId: string };
}

export interface SkillMatrixResponse {
  personnel: Array<{ id: string; name: string; role: string; unitId: string }>;
  skills: Skill[];
  assignments: Array<{
    id: string;
    personnelId: string;
    skillId: string;
    certificationLevel: string;
    expiresAt: string | null;
    certifiedAt: string | null;
    isActive: boolean;
  }>;
}

export interface ExpiringCertification {
  id: string;
  personnelId: string;
  skillId: string;
  certificationLevel: string;
  expiresAt: string;
  certifiedAt: string | null;
  isActive: boolean;
  personnel: { id: string; name: string; role: string };
  skill: Skill;
}

/** Scalar row returned by the delete endpoints (no relation includes). */
export type PersonnelSkillRecord = Omit<PersonnelSkillAssignment, 'skill' | 'personnel'>;

export interface CreateSkillPayload {
  name: string;
  category?: string;
  description?: string;
}

export interface AssignSkillPayload {
  skillId: string;
  certificationLevel?: string;
  certifiedAt?: string;
  expiresAt?: string;
}

@Injectable({ providedIn: 'root' })
export class SkillService {
  private api = inject(ApiService);

  getAllSkills(): Observable<Skill[]> {
    return this.api.get<Skill[]>('/skills');
  }

  createSkill(dto: CreateSkillPayload): Observable<Skill> {
    return this.api.post<Skill>('/skills', dto);
  }

  deleteSkill(id: string): Observable<Skill> {
    return this.api.delete<Skill>(`/skills/${id}`);
  }

  getSkillMatrix(unitId?: string): Observable<SkillMatrixResponse> {
    const params: Record<string, string> = {};
    if (unitId) params['unitId'] = unitId;
    return this.api.get<SkillMatrixResponse>('/skills/matrix/all', { params });
  }

  getExpiringCertifications(days = 30): Observable<ExpiringCertification[]> {
    return this.api.get<ExpiringCertification[]>(`/skills/expiring?days=${days}`);
  }

  assignSkill(personnelId: string, dto: AssignSkillPayload): Observable<PersonnelSkillAssignment> {
    return this.api.post<PersonnelSkillAssignment>(`/skills/personnel/${personnelId}`, dto);
  }

  getPersonnelSkills(personnelId: string): Observable<PersonnelSkillAssignment[]> {
    return this.api.get<PersonnelSkillAssignment[]>(`/skills/personnel/${personnelId}`);
  }

  updatePersonnelSkill(id: string, dto: Partial<AssignSkillPayload>): Observable<PersonnelSkillAssignment> {
    return this.api.patch<PersonnelSkillAssignment>(`/skills/personnel-skill/${id}`, dto);
  }

  removePersonnelSkill(id: string): Observable<PersonnelSkillRecord> {
    return this.api.delete<PersonnelSkillRecord>(`/skills/personnel-skill/${id}`);
  }
}
