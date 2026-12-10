/**
 * Faz 4 — pure competency diffing for the manual competency editor.
 *
 * The editor only ever changes the two arrays that the authoritative coverage
 * engine reads (`skills` / `deviceSkills`). It never assigns a skill on its own:
 * a change exists only when a user explicitly toggles a person, and only for
 * people whose state actually changed.
 */

export interface EditablePerson {
  personnelId: string;
  name: string;
  personnelType: string;
  skills: string[];
  deviceSkills: string[];
  version: number;
}

export interface CompetencyChange {
  personnelId: string;
  skills: string[];
  deviceSkills: string[];
  /** Optimistic-lock version captured when the editor was opened. */
  version: number;
}

/** A person "holds" a skill when either authoritative field contains it. */
export function holdsSkill(person: EditablePerson, skill: string): boolean {
  return (
    (person.skills ?? []).includes(skill) ||
    (person.deviceSkills ?? []).includes(skill)
  );
}

/** Trim, drop blanks and de-duplicate while preserving order/casing. */
export function normalizeSkills(list: readonly string[] | null | undefined): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of list ?? []) {
    const value = (raw ?? '').trim();
    if (!value || seen.has(value)) continue;
    seen.add(value);
    out.push(value);
  }
  return out;
}

/**
 * Apply an explicit hold/no-hold decision for one skill to one person.
 * Holding a device skill is recorded in `deviceSkills`; removing it clears it
 * from both arrays so coverage can never keep reading a stale claim.
 */
export function applySkillSelection(
  person: EditablePerson,
  skill: string,
  shouldHold: boolean,
): { skills: string[]; deviceSkills: string[] } {
  const skills = normalizeSkills(person.skills);
  const deviceSkills = normalizeSkills(person.deviceSkills);

  if (shouldHold) {
    if (!skills.includes(skill) && !deviceSkills.includes(skill)) {
      deviceSkills.push(skill);
    }
    return { skills, deviceSkills: normalizeSkills(deviceSkills) };
  }

  return {
    skills: skills.filter((s) => s !== skill),
    deviceSkills: deviceSkills.filter((s) => s !== skill),
  };
}

/**
 * Build the minimal set of PUT payloads for a save. People left in their
 * original state (or identical after normalization) are omitted entirely.
 */
export function buildCompetencyChanges(
  people: readonly EditablePerson[],
  skill: string,
  selectedIds: ReadonlySet<string>,
): CompetencyChange[] {
  const changes: CompetencyChange[] = [];
  for (const person of people) {
    const shouldHold = selectedIds.has(person.personnelId);
    if (shouldHold === holdsSkill(person, skill)) continue;

    const next = applySkillSelection(person, skill, shouldHold);
    const unchanged =
      sameList(next.skills, person.skills) &&
      sameList(next.deviceSkills, person.deviceSkills);
    if (unchanged) continue;

    changes.push({
      personnelId: person.personnelId,
      skills: next.skills,
      deviceSkills: next.deviceSkills,
      version: person.version,
    });
  }
  return changes;
}

function sameList(a: string[], b: string[]): boolean {
  const left = normalizeSkills(a);
  const right = normalizeSkills(b);
  return left.length === right.length && left.every((v, i) => v === right[i]);
}
