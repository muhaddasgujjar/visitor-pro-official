import type { LiveRule, Playbook, Scenario } from '@/features/playbooks';

export type LiveStatus = { open: boolean; text: string } | { open: null; inside: number; capacity: number };

/** Minutes after midnight on the phone's clock (the site's local time). */
export function minutesOf(now: Date): number {
  return now.getHours() * 60 + now.getMinutes();
}

/**
 * The tools screen's "Right now" row, from the playbook data and the clock: open inside any window
 * (hospital visiting hours, school pickup), or people inside against the capacity (events).
 */
export function liveStatus(live: LiveRule | undefined, now: Date, onSite: number | null): LiveStatus | null {
  if (!live) return null;
  if (live.kind === 'capacity') return onSite === null ? null : { open: null, inside: onSite, capacity: live.capacity };
  const m = minutesOf(now);
  const open = live.windows.some(([start, end]) => m >= start && m < end);
  return { open, text: open ? live.open : live.closed };
}

/** Event-style scenarios carry the event purpose onto the equipment pass (the canvas rule). */
const EVENT_SCENARIO = /event|banquet|vendor|load-in/i;
const EVENT_PURPOSE = /event|stage|decor|catering/i;

/**
 * The equipment pass purpose a scenario starts with: an event vendor gets the type's event purpose,
 * anything else the type's first equipment purpose.
 */
export function equipmentPurposeFor(playbook: Pick<Playbook, 'equipmentPurposes'>, scenario: Pick<Scenario, 'name'> | null): string {
  const purposes = playbook.equipmentPurposes;
  if (scenario && EVENT_SCENARIO.test(scenario.name)) {
    const event = purposes.find((p) => EVENT_PURPOSE.test(p));
    if (event) return event;
  }
  return purposes[0] ?? '';
}

/**
 * The visit purpose a scenario starts with: the type's purpose that the scenario name mentions, or the
 * scenario name itself (shown as an extra chip on registration).
 */
export function visitPurposeFor(playbook: Pick<Playbook, 'purposes'>, scenario: Pick<Scenario, 'name'>): string {
  const name = scenario.name.toLowerCase();
  return playbook.purposes.find((p) => name.includes(p.toLowerCase())) ?? scenario.name;
}

export type ScenarioCheck = { name: string; details: Record<string, string>; checked: boolean[] };
export type ScenarioProblem = { kind: 'name' } | { kind: 'fields'; labels: string[] } | { kind: 'checks'; left: number };

/** What still blocks a scenario: the visitor name, its extra fields, then every checklist item ticked. */
export function scenarioProblem(scenario: Pick<Scenario, 'fields' | 'checklist'>, form: ScenarioCheck): ScenarioProblem | null {
  if (form.name.trim().length < 2) return { kind: 'name' };
  const missing = scenario.fields.filter((f) => !(form.details[f.label] ?? '').trim()).map((f) => f.label);
  if (missing.length > 0) return { kind: 'fields', labels: missing };
  const left = scenario.checklist.filter((_, i) => !form.checked[i]).length;
  return left > 0 ? { kind: 'checks', left } : null;
}

/** A plate the visitor gave in a scenario field ("Vehicle plate"), to pre-fill the equipment pass. */
export function plateFromDetails(details: Record<string, string>): string {
  const entry = Object.entries(details).find(([label]) => /plate|vehicle (number|no)/i.test(label));
  return entry?.[1].trim() ?? '';
}

/** The scenario answers handed to registration as a route param (JSON); anything malformed is dropped. */
export function parseScenarioDetails(raw: string | undefined): Record<string, string> | undefined {
  if (!raw) return undefined;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    const entries = Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string' && e[1].trim() !== '');
    return entries.length ? Object.fromEntries(entries) : undefined;
  } catch {
    return undefined;
  }
}
