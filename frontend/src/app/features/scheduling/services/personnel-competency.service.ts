import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '../../../core/api/api.service';
import type { CompetencyChange } from '../components/capacity-panel/competency-diff';

/** Minimal shape returned by `PUT /personnel/:id` for a competency edit. */
export interface PersonnelCompetencyUpdated {
  id: string;
  skills?: string[];
  deviceSkills?: string[];
  version?: number;
}

/**
 * Faz 4 — writes competency changes through the existing, audited
 * `PUT /personnel/:id` endpoint. Only the two authoritative fields (plus the
 * optimistic-lock version) are sent, so a competency edit can never move a
 * person between units or touch unrelated data.
 */
@Injectable({ providedIn: 'root' })
export class PersonnelCompetencyService {
  private readonly api = inject(ApiService);

  updateCompetencies(change: CompetencyChange): Observable<PersonnelCompetencyUpdated> {
    return this.api.put<PersonnelCompetencyUpdated>(`/personnel/${change.personnelId}`, {
      skills: change.skills,
      deviceSkills: change.deviceSkills,
      version: change.version,
    });
  }
}
