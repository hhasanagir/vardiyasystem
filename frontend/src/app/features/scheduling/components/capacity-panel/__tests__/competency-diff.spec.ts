import { describe, it, expect } from 'vitest';
import {
  applySkillSelection,
  buildCompetencyChanges,
  holdsSkill,
  normalizeSkills,
  type EditablePerson,
} from '../competency-diff';

function person(overrides: Partial<EditablePerson> = {}): EditablePerson {
  return {
    personnelId: 'p-1',
    name: 'Ali',
    personnelType: 'technician',
    skills: [],
    deviceSkills: [],
    version: 1,
    ...overrides,
  };
}

describe('Faz 4 — competency diffing (manual, no auto-assignment)', () => {
  it('normalizes, trims and de-duplicates skill lists', () => {
    expect(normalizeSkills([' MR_CERTIFIED ', '', 'MR_CERTIFIED', 'CT'])).toEqual([
      'MR_CERTIFIED',
      'CT',
    ]);
    expect(normalizeSkills(null)).toEqual([]);
  });

  it('detects holders across both authoritative fields', () => {
    expect(holdsSkill(person({ skills: ['MR_CERTIFIED'] }), 'MR_CERTIFIED')).toBe(true);
    expect(holdsSkill(person({ deviceSkills: ['MR_CERTIFIED'] }), 'MR_CERTIFIED')).toBe(true);
    expect(holdsSkill(person(), 'MR_CERTIFIED')).toBe(false);
  });

  it('records a held device skill in deviceSkills', () => {
    const next = applySkillSelection(person(), 'MR_CERTIFIED', true);
    expect(next.skills).toEqual([]);
    expect(next.deviceSkills).toEqual(['MR_CERTIFIED']);
  });

  it('removes a released skill from both arrays', () => {
    const next = applySkillSelection(
      person({ skills: ['MR_CERTIFIED'], deviceSkills: ['MR_CERTIFIED', 'CT'] }),
      'MR_CERTIFIED',
      false,
    );
    expect(next.skills).toEqual([]);
    expect(next.deviceSkills).toEqual(['CT']);
  });

  it('emits a change only for people whose state actually changed', () => {
    const people: EditablePerson[] = [
      person({ personnelId: 'p-1', version: 4 }), // will be selected → add
      person({ personnelId: 'p-2', skills: ['MR_CERTIFIED'], version: 2 }), // already holds → no change
      person({ personnelId: 'p-3', version: 1 }), // stays unselected → no change
    ];
    const changes = buildCompetencyChanges(people, 'MR_CERTIFIED', new Set(['p-1', 'p-2']));

    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      personnelId: 'p-1',
      deviceSkills: ['MR_CERTIFIED'],
      version: 4,
    });
  });

  it('emits a release change with the captured lock version', () => {
    const people = [person({ personnelId: 'p-9', deviceSkills: ['MR_CERTIFIED'], version: 7 })];
    const changes = buildCompetencyChanges(people, 'MR_CERTIFIED', new Set());

    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      personnelId: 'p-9',
      skills: [],
      deviceSkills: [],
      version: 7,
    });
  });

  it('produces no changes when the selection matches the current state', () => {
    const people = [person({ personnelId: 'p-1' })];
    expect(buildCompetencyChanges(people, 'MR_CERTIFIED', new Set())).toEqual([]);
  });
});
