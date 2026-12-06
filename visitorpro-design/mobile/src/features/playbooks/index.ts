import { PLAYBOOKS } from './data';
import { orgTypes, type OrgType, type Playbook, type Scenario } from './types';

export { PLAYBOOKS };
export * from './types';

export function isOrgType(value: unknown): value is OrgType {
  return typeof value === 'string' && (orgTypes as readonly string[]).includes(value);
}

/** The playbook for an organization type. Unknown types fall back to Office, as in the canvas. */
export function getPlaybook(type: string | null | undefined): Playbook {
  return isOrgType(type) ? PLAYBOOKS[type] : PLAYBOOKS.office;
}

export function findScenario(type: OrgType, scenarioId: string): Scenario | undefined {
  return PLAYBOOKS[type].scenarios.find((s) => s.id === scenarioId);
}

/** Scenarios that issue a vehicle and equipment pass. */
export function equipmentScenarios(type: OrgType): Scenario[] {
  return PLAYBOOKS[type].scenarios.filter((s) => s.equipmentPass);
}
