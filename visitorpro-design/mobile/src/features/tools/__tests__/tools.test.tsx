import { fireEvent, screen, within } from '@testing-library/react-native';

import { orgTypes, PLAYBOOKS, type OrgType } from '@/features/playbooks';
import { clock } from '@/lib/clock';
import { db } from '@/mocks/db';

import { signedInDevice, startApp } from '../../../../test/app';
import { setOnline } from '../../../../test/network';

const setType = (type: OrgType) => {
  db.current.orgs.find((o) => o.id === 'org_crescent')!.type = type;
};

/** Today at the given local time. */
const todayAt = (h: number, m = 0) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};

beforeEach(() => signedInDevice('imran.shah'));

describe('tools screen', () => {
  it.each(orgTypes)('opens for a %s organization from the Home tools card', async (type) => {
    setType(type);
    await startApp('/home');
    await fireEvent.press(await screen.findByTestId('home-tools'));
    expect(await screen.findByTestId(`tools-screen-${type}`)).toBeOnTheScreen();
    const playbook = PLAYBOOKS[type];
    expect(screen.getByTestId('tools-head')).toHaveTextContent(new RegExp(playbook.label));
    for (const s of playbook.scenarios) expect(screen.getByTestId(`scenario-${s.id}`)).toHaveTextContent(new RegExp(s.name));
    expect(screen.getByTestId('tools-rules')).toHaveTextContent(new RegExp(`Site rules for ${playbook.label}`));
    expect(screen.getByTestId('tools-equipment')).toBeOnTheScreen();
  });

  it.each([
    [10, 59, 'Outside visiting hours'],
    [11, 0, 'Visiting hours are open'],
    [14, 0, 'Outside visiting hours'],
    [17, 30, 'Visiting hours are open'],
    [19, 0, 'Outside visiting hours'],
  ])('computes the hospital visiting hours from the clock at %i:%i', async (h, m, text) => {
    setType('hospital');
    const now = jest.spyOn(clock, 'now').mockReturnValue(todayAt(h, m));
    await startApp('/tools');
    expect(await screen.findByTestId('tools-live-value')).toHaveTextContent(text);
    now.mockRestore();
  });

  it('shows the people inside against the capacity for events', async () => {
    setType('events');
    await startApp('/tools');
    expect(await screen.findByTestId('tools-live-value')).toHaveTextContent(/^Inside now \d+ of 300$/);
  });

  it('opens equipment passes from the tools screen', async () => {
    await startApp('/tools');
    await fireEvent.press(await screen.findByTestId('tools-equipment'));
    expect(await screen.findByTestId('eq-list-screen')).toBeOnTheScreen();
  });

  it('shows the offline note but keeps the scenarios', async () => {
    setOnline(false);
    await startApp('/tools');
    expect(await screen.findByTestId('scenario-o1')).toBeOnTheScreen();
    expect(screen.getByText('You are offline. Scenarios still work; the live counts may be old.')).toBeOnTheScreen();
  });
});

describe('scenario sheet', () => {
  it('blocks until the name, the fields and every check are done, then pre-fills registration', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/tools');
    await fireEvent.press(await screen.findByTestId('scenario-o1'));
    const sheet = await screen.findByTestId('scenario-sheet-o1');
    expect(within(sheet).getByTestId('scenario-checks-count')).toHaveTextContent('Checks before entry 0 of 4');

    await fireEvent.press(screen.getByTestId('scenario-go'));
    expect(await screen.findByTestId('scenario-problem')).toHaveTextContent('Enter the visitor name');
    await fireEvent.changeText(screen.getByTestId('scenario-name'), 'Ali Raza');
    await fireEvent.press(screen.getByTestId('scenario-go'));
    expect(screen.getByTestId('scenario-problem')).toHaveTextContent('Fill in: Position applied for');
    await fireEvent.changeText(screen.getByTestId('scenario-field-0'), 'QA engineer');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'CV and ID seen' }));
    await fireEvent.press(screen.getByTestId('scenario-go'));
    expect(screen.getByTestId('scenario-problem')).toHaveTextContent('Checks still to confirm: 3');
    expect(screen.getByTestId('scenario-checks-count')).toHaveTextContent('Checks before entry 1 of 4');
    for (const c of ['NDA signed on screen', 'HR has confirmed the slot', 'Escort assigned to the HR floor']) await fireEvent.press(screen.getByRole('checkbox', { name: c }));
    await fireEvent.press(screen.getByTestId('scenario-go'));

    expect(await screen.findByTestId('register-screen')).toBeOnTheScreen();
    expect(await screen.findByTestId('register-name')).toHaveProp('value', 'Ali Raza');
    // The purpose is on the second step.
    await fireEvent.changeText(screen.getByTestId('register-phone'), '+92 333 4445556');
    await fireEvent.press(screen.getByTestId('register-next'));
    expect(await screen.findByText('Visit details')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Interview' })).toBeSelected();
  });

  it('a vehicle scenario goes to a new equipment pass with the driver, plate and event purpose', async () => {
    setType('warehouse');
    await startApp('/tools');
    await fireEvent.press(await screen.findByTestId('scenario-w1'));
    await screen.findByTestId('scenario-sheet-w1');
    expect(screen.getByTestId('scenario-go')).toHaveTextContent('Check in and list the load');
    await fireEvent.changeText(screen.getByTestId('scenario-name'), 'Kashif Driver');
    await fireEvent.changeText(screen.getByTestId('scenario-field-0'), 'Swift Cargo');
    await fireEvent.changeText(screen.getByTestId('scenario-field-1'), 'lea 9981');
    for (const c of PLAYBOOKS.warehouse.scenarios.find((s) => s.id === 'w1')!.checklist) await fireEvent.press(screen.getByRole('checkbox', { name: c }));
    await fireEvent.press(screen.getByTestId('scenario-go'));

    expect(await screen.findByTestId('eq-driver-name')).toHaveProp('value', 'Kashif Driver');
    expect(screen.getByTestId('eq-plate')).toHaveProp('value', 'LEA 9981');
    expect(screen.getByRole('button', { name: 'Inbound load' })).toBeSelected();
  });

  it('an event vendor defaults to the event purpose', async () => {
    await startApp('/tools');
    await fireEvent.press(await screen.findByTestId('scenario-ev_office'));
    await screen.findByTestId('scenario-sheet-ev_office');
    await fireEvent.changeText(screen.getByTestId('scenario-name'), 'Asif Khan');
    const scenario = PLAYBOOKS.office.scenarios.find((s) => s.id === 'ev_office')!;
    for (const [i] of scenario.fields.entries()) await fireEvent.changeText(screen.getByTestId(`scenario-field-${i}`), 'x');
    for (const c of scenario.checklist) await fireEvent.press(screen.getByRole('checkbox', { name: c }));
    await fireEvent.press(screen.getByTestId('scenario-go'));
    expect(await screen.findByRole('button', { name: 'Event setup' })).toBeSelected();
  });
});

describe("the organization's own playbook (W5)", () => {
  const custom = {
    purposes: ['Board meeting'],
    equipmentPurposes: [],
    rules: [{ label: 'Parking', value: 'Basement only' }],
    scenarios: [{ id: 'custom-auditor', name: 'Auditor', description: 'Engagement letter first', equipmentPass: false, fields: [], checklist: ['Letter seen'] }],
  };

  it('shows the scenarios and rules an admin set in the console', async () => {
    db.current.playbooks.org_crescent = { baseType: 'office', edit: custom, updatedAt: new Date().toISOString(), updatedByName: 'Sara Qureshi' };
    setType('office');
    await startApp('/tools');
    expect(await screen.findByTestId('scenario-custom-auditor')).toHaveTextContent(/Auditor/);
    expect(screen.queryByTestId(`scenario-${PLAYBOOKS.office.scenarios[0]!.id}`)).toBeNull();
    expect(screen.getByTestId('tools-rules')).toHaveTextContent(/Basement only/);
  });

  it('ignores an edit made for another type and uses the type playbook', async () => {
    db.current.playbooks.org_crescent = { baseType: 'hotel', edit: custom, updatedAt: new Date().toISOString(), updatedByName: 'Sara Qureshi' };
    setType('office');
    await startApp('/tools');
    expect(await screen.findByTestId(`scenario-${PLAYBOOKS.office.scenarios[0]!.id}`)).toBeOnTheScreen();
    expect(screen.queryByTestId('scenario-custom-auditor')).toBeNull();
  });
});
