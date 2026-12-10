import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { PLAYBOOKS } from '@/features/playbooks';

import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { PlaybookEditor } from './playbook';
import { checkPlaybook, draftOf } from './playbook-rules';

beforeEach(() => resetMockApi());

describe('checkPlaybook', () => {
  const office = draftOf(PLAYBOOKS.office);
  it('accepts the defaults as they are', () => {
    expect(checkPlaybook(office).input).toEqual(office);
  });
  it('names what stops a save', () => {
    const keys = (d: typeof office) => checkPlaybook(d).problems.map((p) => p.key);
    expect(keys({ ...office, purposes: [] })).toEqual(['playbook.err.noPurpose']);
    expect(keys({ ...office, purposes: ['Meeting', ' meeting '] })).toEqual(['playbook.err.twice']);
    expect(keys({ ...office, rules: [{ label: 'Parking', value: ' ' }] })).toEqual(['playbook.err.rule']);
    expect(keys({ ...office, scenarios: [] })).toEqual(['playbook.err.noScenario']);
    expect(keys({ ...office, scenarios: [{ ...office.scenarios[0]!, name: '', checklist: [''] }] })).toEqual(['playbook.err.scenarioName', 'playbook.err.check']);
  });
  it('trims what it sends', () => {
    const out = checkPlaybook({ ...office, purposes: ['  Board meeting  '] }).input!;
    expect(out.purposes).toEqual(['Board meeting']);
  });
});

it('edits purposes, rules and a new scenario, saves, and resets to the defaults', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <PlaybookEditor />);
  const user = userEvent.setup();

  expect(await screen.findByText('The Office defaults')).toBeInTheDocument();
  const first = PLAYBOOKS.office.purposes[0]!;
  await user.click(screen.getByRole('button', { name: `Remove ${first}` }));
  expect(screen.getByText('You have unsaved changes.')).toBeInTheDocument();

  await user.click(screen.getAllByRole('button', { name: '+ Add a purpose' })[0]!);
  const count = PLAYBOOKS.office.purposes.length;
  await user.type(screen.getByLabelText(`Visit purpose ${count}`), 'Board meeting');

  await user.click(screen.getByRole('button', { name: '+ Add a scenario' }));
  // An empty scenario cannot be saved.
  await user.click(screen.getByRole('button', { name: 'Save playbook' }));
  expect(screen.getByRole('alert')).toHaveTextContent(`Scenario ${PLAYBOOKS.office.scenarios.length + 1} needs a name.`);

  const added = screen.getByRole('group', { name: `Scenario ${PLAYBOOKS.office.scenarios.length + 1}` });
  await user.type(within(added).getByLabelText('Name'), 'Auditor');
  await user.click(within(screen.getByRole('group', { name: 'Auditor' })).getByRole('button', { name: '+ Add a checklist item' }));
  await user.type(screen.getByLabelText('Checklist item 1 of Auditor'), 'Engagement letter seen');
  await user.click(screen.getByRole('button', { name: 'Save playbook' }));
  expect(await screen.findByText('Saved. Phones pick it up the next time they are online.')).toBeInTheDocument();
  expect(screen.getByText(/^Edited by Sara Qureshi/)).toBeInTheDocument();

  const saved = (await session.api.playbook.get()).playbook;
  expect(saved.purposes).not.toContain(first);
  expect(saved.purposes).toContain('Board meeting');
  expect(saved.scenarios.at(-1)).toMatchObject({ name: 'Auditor', checklist: ['Engagement letter seen'] });
  expect(saved.scenarios.at(-1)!.id).toMatch(/^custom-/);

  await user.click(screen.getByRole('button', { name: 'Reset to the defaults' }));
  await user.click(screen.getByRole('button', { name: 'Yes, reset' }));
  expect(await screen.findByText('Back to the defaults.')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText('The Office defaults')).toBeInTheDocument());
  expect((await session.api.playbook.get()).customized).toBe(false);
  const audit = await session.api.audit.list({ q: 'playbook' });
  expect(audit.items.map((a) => a.action)).toEqual(['playbook.reset', 'playbook.update']);
  // Much typing: longer than the default five seconds when the suite runs in parallel.
}, 20_000);

it('moves a scenario and discards unsaved changes', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <PlaybookEditor />);
  const user = userEvent.setup();
  const [a, b] = PLAYBOOKS.office.scenarios;
  await user.click(await screen.findByRole('button', { name: `Move up: ${b!.name}` }));
  const groups = screen.getAllByRole('group').filter((g) => g.tagName === 'FIELDSET');
  expect(groups[0]).toHaveAccessibleName(b!.name);
  expect(groups[1]).toHaveAccessibleName(a!.name);
  await user.click(screen.getByRole('button', { name: 'Discard changes' }));
  expect(screen.getAllByRole('group').filter((g) => g.tagName === 'FIELDSET')[0]).toHaveAccessibleName(a!.name);
});
