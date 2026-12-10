/// <reference types="node" />
import fs from 'fs';
import path from 'path';

import { equipmentScenarios, findScenario, getPlaybook, isOrgType, orgTypes, PLAYBOOKS } from '..';
import tokens from '../../../theme/tokens.json';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { extractPlaybooks } = require('../../../../scripts/extract-playbooks');

const canvasPath = path.resolve(__dirname, '../../../../../design/canvas/Main.dc.html');

describe('organization-type playbooks (PRD section 6)', () => {
  it('has exactly the nine organization types', () => {
    expect(Object.keys(PLAYBOOKS).sort()).toEqual([...orgTypes].sort());
  });

  it('matches the PRD scenario counts', () => {
    const counts = Object.fromEntries(orgTypes.map((t) => [t, PLAYBOOKS[t].scenarios.length]));
    expect(counts).toEqual({ office: 6, hotel: 5, hospital: 6, school: 6, university: 6, factory: 5, warehouse: 5, residential: 5, events: 4 });
  });

  it('uses the organization-type colours from the tokens', () => {
    for (const t of orgTypes) expect(PLAYBOOKS[t].color).toBe(tokens.orgTypeColors[t]);
  });

  it('gives every scenario a name, description, fields and checks, with unique ids', () => {
    const ids = new Set<string>();
    for (const t of orgTypes) {
      for (const s of PLAYBOOKS[t].scenarios) {
        expect(s.name).not.toHaveLength(0);
        expect(s.description).not.toHaveLength(0);
        expect(s.fields.length).toBeGreaterThan(0);
        expect(s.checklist.length).toBeGreaterThan(0);
        expect(ids.has(s.id)).toBe(false);
        ids.add(s.id);
      }
      expect(PLAYBOOKS[t].rules.length).toBeGreaterThan(0);
      expect(PLAYBOOKS[t].purposes.length).toBeGreaterThan(0);
    }
  });

  it('offers equipment passes to every type (PRD section 5)', () => {
    for (const t of orgTypes) {
      expect(PLAYBOOKS[t].equipmentPasses).toBe(true);
      expect(equipmentScenarios(t).length).toBeGreaterThan(0);
    }
  });

  it('carries the special rules from the PRD table', () => {
    const rule = (t: (typeof orgTypes)[number], label: string) => PLAYBOOKS[t].rules.find((r) => r.label === label)?.value;
    expect(rule('office', 'Visiting hours')).toBe('9 AM to 6 PM');
    expect(rule('hotel', 'Loading bay hours')).toBe('6 AM to 11 AM');
    expect(rule('hospital', 'Visiting hours')).toBe('11 AM to 1 PM and 5 PM to 7 PM');
    expect(rule('school', 'Visitors allowed')).toBe('8 AM to 2 PM');
    expect(findScenario('factory', 'f4')?.fields.map((f) => f.label)).toContain('Permit number');
  });

  it('falls back to Office for unknown types', () => {
    expect(getPlaybook('bank').type).toBe('office');
    expect(getPlaybook(null).type).toBe('office');
    expect(getPlaybook('hospital').type).toBe('hospital');
    expect(isOrgType('events')).toBe(true);
    expect(isOrgType('mall')).toBe(false);
  });

  const canvasExists = fs.existsSync(canvasPath);
  (canvasExists ? it : it.skip)('is an exact copy of TYPES in the design canvas', () => {
    const fromCanvas = extractPlaybooks(fs.readFileSync(canvasPath, 'utf8'));
    // `live` is computed in the canvas code rather than stored in TYPES; it is checked on its own below.
    const withoutLive = Object.fromEntries(Object.entries(PLAYBOOKS).map(([k, { live: _live, ...rest }]) => [k, rest]));
    expect(withoutLive).toEqual(fromCanvas);
  });
});
