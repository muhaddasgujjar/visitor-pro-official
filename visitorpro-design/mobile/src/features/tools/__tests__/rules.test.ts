import { PLAYBOOKS, orgTypes } from '@/features/playbooks';

import { equipmentPurposeFor, liveStatus, parseScenarioDetails, plateFromDetails, scenarioProblem, visitPurposeFor } from '../rules';

const at = (h: number, m = 0) => new Date(2026, 11, 6, h, m);

describe('hospital visiting hours from the clock', () => {
  const live = PLAYBOOKS.hospital.live;
  it.each([
    [10, 59, false],
    [11, 0, true],
    [12, 59, true],
    [13, 0, false],
    [16, 30, false],
    [17, 0, true],
    [18, 59, true],
    [19, 0, false],
    [23, 0, false],
  ])('%i:%i open is %s', (h, m, open) => {
    expect(liveStatus(live, at(h, m), null)).toEqual({ open, text: open ? 'Visiting hours are open' : 'Outside visiting hours' });
  });

  it('school pickup window and event capacity come from the same data', () => {
    expect(liveStatus(PLAYBOOKS.school.live, at(13, 30), null)).toEqual({ open: true, text: 'Pickup window is open' });
    expect(liveStatus(PLAYBOOKS.school.live, at(9), null)).toEqual({ open: false, text: 'Class hours' });
    expect(liveStatus(PLAYBOOKS.events.live, at(9), 120)).toEqual({ open: null, inside: 120, capacity: 300 });
    expect(liveStatus(PLAYBOOKS.events.live, at(9), null)).toBeNull();
    expect(liveStatus(PLAYBOOKS.office.live, at(9), 4)).toBeNull();
  });
});

describe('scenario checklist gating', () => {
  const scenario = PLAYBOOKS.office.scenarios.find((s) => s.id === 'o1')!;
  const all = scenario.checklist.map(() => true);

  it('needs the name, then the fields, then every check ticked', () => {
    expect(scenarioProblem(scenario, { name: '', details: {}, checked: all })).toEqual({ kind: 'name' });
    expect(scenarioProblem(scenario, { name: 'Ali Raza', details: {}, checked: all })).toEqual({ kind: 'fields', labels: ['Position applied for'] });
    const details = { 'Position applied for': 'QA engineer' };
    expect(scenarioProblem(scenario, { name: 'Ali Raza', details, checked: [true, false, true, false] })).toEqual({ kind: 'checks', left: 2 });
    expect(scenarioProblem(scenario, { name: 'Ali Raza', details, checked: all })).toBeNull();
  });

  it('every scenario of every type has a name and a checklist', () => {
    for (const type of orgTypes) for (const s of PLAYBOOKS[type].scenarios) expect(s.name && s.checklist.length > 0).toBeTruthy();
  });
});

describe('scenario pre-fill', () => {
  it('an event vendor gets the event purpose on the equipment pass; others the first purpose', () => {
    expect(equipmentPurposeFor(PLAYBOOKS.office, { name: 'Event company vehicle' })).toBe('Event setup');
    expect(equipmentPurposeFor(PLAYBOOKS.hotel, { name: 'Banquet or event vendor' })).toBe('Event setup');
    expect(equipmentPurposeFor(PLAYBOOKS.events, { name: 'Vendor load-in' })).toBe('Stage and sound');
    expect(equipmentPurposeFor(PLAYBOOKS.warehouse, { name: 'Inbound truck' })).toBe('Inbound load');
    expect(equipmentPurposeFor(PLAYBOOKS.hospital, null)).toBe('Medical supplies');
  });

  it('a visit purpose comes from the type purposes the scenario names, or the scenario itself', () => {
    expect(visitPurposeFor(PLAYBOOKS.hospital, { name: 'Patient visit' })).toBe('Patient visit');
    expect(visitPurposeFor(PLAYBOOKS.office, { name: 'Interview candidate' })).toBe('Interview');
    expect(visitPurposeFor(PLAYBOOKS.office, { name: 'Something else' })).toBe('Something else');
  });

  it('reads a plate field and the answers handed to registration', () => {
    expect(plateFromDetails({ Carrier: 'Swift', 'Vehicle plate': ' LEA-9981 ' })).toBe('LEA-9981');
    expect(plateFromDetails({ Carrier: 'Swift' })).toBe('');
    expect(parseScenarioDetails('{"Ward":"B-4","Bed":" "}')).toEqual({ Ward: 'B-4' });
    expect(parseScenarioDetails('not json')).toBeUndefined();
    expect(parseScenarioDetails('[1]')).toBeUndefined();
    expect(parseScenarioDetails(undefined)).toBeUndefined();
  });
});
