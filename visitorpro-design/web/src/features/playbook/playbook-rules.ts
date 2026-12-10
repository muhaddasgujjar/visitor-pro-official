import type { UpdatePlaybookInput } from '@/api/schema';
import type { Playbook, Scenario } from '@/features/playbooks/types';

import { t, type TranslationKey } from '~/i18n';

/** The editable parts of a playbook, as the editor holds them while someone types. */
export type PlaybookDraft = UpdatePlaybookInput;

/** The API's limits (backend src/playbooks/playbook.service.ts). */
export const LIMITS = { purposes: 20, rules: 12, scenarios: 20, fields: 8, checklist: 12 } as const;

export type PlaybookProblem = { key: TranslationKey; params?: Record<string, string | number> };

export function draftOf(p: Playbook): PlaybookDraft {
  return {
    purposes: [...p.purposes],
    equipmentPurposes: [...p.equipmentPurposes],
    rules: p.rules.map((r) => ({ ...r })),
    scenarios: p.scenarios.map((s) => ({ ...s, fields: s.fields.map((f) => ({ ...f })), checklist: [...s.checklist] })),
  };
}

export function sameDraft(a: PlaybookDraft, b: PlaybookDraft): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** A new scenario's id: never one of the type's ids, so the app tells them apart. */
export function newScenario(): Scenario {
  return { id: `custom-${crypto.randomUUID().slice(0, 8)}`, name: '', description: '', equipmentPass: false, fields: [], checklist: [] };
}

const blank = (s: string) => s.trim().length === 0;
const dupes = (list: string[]) => {
  const seen = new Set<string>();
  return list.find((x) => {
    const k = x.trim().toLowerCase();
    if (seen.has(k)) return true;
    seen.add(k);
    return false;
  });
};

/** What would stop a save, in reading order; the trimmed input when nothing does. */
export function checkPlaybook(d: PlaybookDraft): { input: PlaybookDraft | null; problems: PlaybookProblem[] } {
  const problems: PlaybookProblem[] = [];
  const add = (key: TranslationKey, params?: PlaybookProblem['params']) => problems.push({ key, params });

  if (d.purposes.length === 0) add('playbook.err.noPurpose');
  for (const [list, what] of [
    [d.purposes, 'playbook.purposes'],
    [d.equipmentPurposes, 'playbook.equipmentPurposes'],
  ] as const) {
    if (list.some(blank)) add('playbook.err.blankIn', { list: t(what) });
    if (list.some((x) => x.trim().length > 60)) add('playbook.err.long', { list: t(what), n: 60 });
    const twice = dupes(list.filter((x) => !blank(x)));
    if (twice) add('playbook.err.twice', { name: twice.trim() });
  }
  if (d.rules.some((r) => blank(r.label) || blank(r.value))) add('playbook.err.rule');
  if (d.scenarios.length === 0) add('playbook.err.noScenario');
  d.scenarios.forEach((s, i) => {
    const name = s.name.trim() || `#${i + 1}`;
    if (blank(s.name)) add('playbook.err.scenarioName', { n: i + 1 });
    if (s.fields.some((f) => blank(f.label))) add('playbook.err.field', { name });
    if (s.checklist.some(blank)) add('playbook.err.check', { name });
  });
  const twice = dupes(d.scenarios.map((s) => s.name).filter((x) => !blank(x)));
  if (twice) add('playbook.err.twice', { name: twice.trim() });
  if (problems.length) return { input: null, problems };
  const trim = (s: string) => s.trim();
  return {
    problems,
    input: {
      purposes: d.purposes.map(trim),
      equipmentPurposes: d.equipmentPurposes.map(trim),
      rules: d.rules.map((r) => ({ label: r.label.trim(), value: r.value.trim() })),
      scenarios: d.scenarios.map((s) => ({
        ...s,
        name: s.name.trim(),
        description: s.description.trim(),
        fields: s.fields.map((f) => ({ label: f.label.trim(), placeholder: f.placeholder.trim() })),
        checklist: s.checklist.map(trim),
      })),
    },
  };
}
