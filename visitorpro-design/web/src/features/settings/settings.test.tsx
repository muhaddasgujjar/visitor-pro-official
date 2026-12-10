import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Settings } from '@/api/schema';

import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { settingsChanges, settingsDraft, SettingsPage } from './settings';

beforeEach(() => resetMockApi());

describe('settingsChanges', () => {
  const saved: Settings = {
    requireIdScan: true,
    requirePhoto: false,
    hostApproval: false,
    consent: true,
    overstayAlerts: true,
    watchlistScreening: true,
    retentionDays: 90,
    photoPolicy: 'optional',
    capacity: null,
    endOfDay: '20:00',
  };
  it('sends only what changed', () => {
    expect(settingsChanges(saved, { ...settingsDraft(saved), hostApproval: true, capacity: '40' }).changes).toEqual({ hostApproval: true, capacity: 40 });
    expect(settingsChanges(saved, settingsDraft(saved)).changes).toEqual({});
  });
  it('refuses a bad capacity or time', () => {
    expect(settingsChanges(saved, { ...settingsDraft(saved), capacity: '0' }).problem).toBe('settings.err.capacity');
    expect(settingsChanges(saved, { ...settingsDraft(saved), endOfDay: '25:00' }).problem).toBe('settings.err.endOfDay');
  });
});

it('changes policies and retention, and renames the organization', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <SettingsPage />);
  const user = userEvent.setup();

  const host = await screen.findByRole('switch', { name: 'Host approval' });
  const before = host.getAttribute('aria-checked') === 'true';
  await user.click(host);
  await user.selectOptions(screen.getByLabelText('Keep ID images for'), '30');
  await user.type(screen.getByLabelText('Most people on site at once'), 'x');
  await user.click(screen.getByRole('button', { name: 'Save settings' }));
  expect(await screen.findByText('Saved.')).toBeInTheDocument();
  const next = await session.api.settings.get();
  expect(next.hostApproval).toBe(!before);
  expect(next.retentionDays).toBe(30);

  const audit = await session.api.audit.list({ type: 'admin' });
  expect(audit.items.some((a) => /retention to 30 days/.test(a.summary))).toBe(true);

  const name = screen.getByLabelText('Name');
  await user.clear(name);
  expect(screen.getByText('Enter a name.')).toBeInTheDocument();
  await user.type(name, 'Crescent Tech Park North');
  await user.click(screen.getByRole('button', { name: 'Save organization' }));
  const form = screen.getByRole('button', { name: 'Save organization' }).closest('form')!;
  expect(await within(form).findByText('Saved.')).toBeInTheDocument();
  expect(session.store.getState().orgs.find((o) => o.id === session.store.getState().orgId)?.name).toBe('Crescent Tech Park North');
});

it('warns that a new type changes the playbook', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <SettingsPage />);
  const user = userEvent.setup();
  await user.selectOptions(await screen.findByLabelText('Type'), 'hospital');
  expect(screen.getByText(/switches to the Hospital playbook/)).toBeInTheDocument();
});
