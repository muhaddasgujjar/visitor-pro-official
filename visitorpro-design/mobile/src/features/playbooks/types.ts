export const orgTypes = ['office', 'hotel', 'hospital', 'school', 'university', 'factory', 'warehouse', 'residential', 'events'] as const;
export type OrgType = (typeof orgTypes)[number];

/** One extra form field shown when the scenario is picked. */
export type ScenarioField = { label: string; placeholder: string };

/** A scenario is data: a name, a short description, form fields and a checklist (PRD section 6). */
export type Scenario = {
  id: string;
  name: string;
  description: string;
  /** True when the scenario issues a vehicle and equipment pass. */
  equipmentPass: boolean;
  fields: ScenarioField[];
  checklist: string[];
};

export type HouseRule = { label: string; value: string };

/** Minutes after midnight, site local time: [start, end), e.g. [660, 780] is 11 AM to 1 PM. */
export type TimeWindow = [number, number];

/**
 * The "Right now" row on the tools screen, computed from data and the clock (rule 5: no per-type code).
 * window: open inside any window. capacity: people inside now against the limit.
 */
export type LiveRule =
  | { kind: 'window'; windows: TimeWindow[]; open: string; closed: string }
  | { kind: 'capacity'; capacity: number };

export type Playbook = {
  type: OrgType;
  label: string;
  color: string;
  tagline: string;
  /** Equipment passes are available to every organization type (PRD section 5). */
  equipmentPasses: boolean;
  /** Purposes offered on a new equipment pass. */
  equipmentPurposes: string[];
  /** Purposes offered on visitor registration. */
  purposes: string[];
  rules: HouseRule[];
  /** Optional live status row (hospital visiting hours, school pickup window, event capacity). */
  live?: LiveRule;
  scenarios: Scenario[];
};
