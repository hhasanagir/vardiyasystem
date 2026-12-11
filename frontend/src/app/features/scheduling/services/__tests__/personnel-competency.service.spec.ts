import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { of } from 'rxjs';
import { PersonnelCompetencyService } from '../personnel-competency.service';
import { ApiService } from '../../../../core/api/api.service';

/**
 * Faz 6 — the competency write path must stay narrow: only the two
 * authoritative skill arrays plus the optimistic-lock version may leave the
 * client. This is what prevents a competency edit from touching units,
 * identity fields or tenant data.
 */
describe('Faz 6 — PersonnelCompetencyService payload contract', () => {
  let api: { put: ReturnType<typeof vi.fn> };
  let service: PersonnelCompetencyService;

  beforeEach(() => {
    api = { put: vi.fn(() => of({ id: 'p-1', version: 8 })) };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        PersonnelCompetencyService,
        { provide: ApiService, useValue: api },
      ],
    });
    service = TestBed.inject(PersonnelCompetencyService);
  });

  it('sends only skills, deviceSkills and version to the audited endpoint', () => {
    service
      .updateCompetencies({
        personnelId: 'p-1',
        skills: ['CT'],
        deviceSkills: ['MR_CERTIFIED'],
        version: 7,
      })
      .subscribe();

    expect(api.put).toHaveBeenCalledWith('/personnel/p-1', {
      skills: ['CT'],
      deviceSkills: ['MR_CERTIFIED'],
      version: 7,
    });
  });

  it('keeps an explicit release as empty arrays (no omission)', () => {
    service
      .updateCompetencies({
        personnelId: 'p-9',
        skills: [],
        deviceSkills: [],
        version: 4,
      })
      .subscribe();

    expect(api.put).toHaveBeenCalledWith('/personnel/p-9', {
      skills: [],
      deviceSkills: [],
      version: 4,
    });
  });
});
