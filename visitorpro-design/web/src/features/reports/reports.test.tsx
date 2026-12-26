import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { changeText } from '~/lib/change';

import { periodText, Reports, uncharted } from './reports';
import { checkSchedule } from './schedules';

beforeEach(() => resetMockApi());

describe('report wording', () => {
  it('says the change in words against the right period', () => {
    expect(changeText(5, 3, 'daily')).toBe('2 more than all of yesterday');
    expect(changeText(1, 4, 'weekly')).toBe('3 fewer than the 7 days before');
    expect(changeText(2, 2, 'monthly')).toBe('Same as the 30 days before');
  });
  it('names the period; the end is exclusive', () => {
    expect(periodText({ range: 'daily', from: '2026-12-10T00:00:00Z', to: '2026-12-10T12:00:00Z' })).toBe('Today so far');
    const text = periodText({ range: 'weekly', from: new Date(2026, 11, 4).toISOString(), to: new Date(2026, 11, 11).toISOString() });
    // The browser's locale orders day and month; the last day shown is the 10th, not the 11th.
    expect(text).toMatch(/\b4\b.* – .*\b10\b/);
    expect(text).not.toContain('11');
  });
  it('counts daily check-ins the chart leaves out (before 8 AM)', () => {
    const totals = { visitors: 3, checkedIn: 3, checkedOut: 0, pending: 0 };
    const base = { from: '', to: '', totals, previous: totals, traffic: [{ label: '8a', count: 1 }] };
    expect(uncharted({ ...base, range: 'daily' })).toBe(2);
    expect(uncharted({ ...base, range: 'weekly' })).toBe(0);
  });
  it('needs someone to send a schedule to when it is on', () => {
    expect(checkSchedule({ enabled: true, recipients: [] }).problem).toBe('reports.schedule.needOne');
    expect(checkSchedule({ enabled: false, recipients: [] }).problem).toBeNull();
  });
});

it('shows totals, the chart per period, and downloads the PDF', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Reports />);
  const user = userEvent.setup();

  expect(await screen.findByText('Checked in')).toBeInTheDocument();
  expect(screen.getByText('Today so far')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Last 7 days' }));
  expect(await screen.findByText('Each of the last 7 days')).toBeInTheDocument();
  const table = screen.getByRole('table', { name: 'Check-ins in this period, as a table' });
  expect(within(table).getAllByRole('row')).toHaveLength(8);

  const tab = { opener: {}, location: { href: '' }, close: vi.fn() };
  const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
  await user.click(screen.getByRole('button', { name: 'Download PDF' }));
  await waitFor(() => expect(tab.location.href).toContain('reports%2Fweekly.pdf'));
  expect(tab.opener).toBeNull();
  open.mockRestore();
});

it('turns on a report email for an admin, refuses nobody, and logs it', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <Reports />);
  const user = userEvent.setup();

  const weekly = await screen.findByRole('form', { name: 'Weekly report' });
  expect(within(weekly).getByText('Off')).toBeInTheDocument();
  await user.click(within(weekly).getByRole('switch', { name: 'Email the Weekly report' }));
  // Turning it on picks the admin doing it; only admins are offered.
  const sara = within(weekly).getByRole('checkbox', { name: 'Sara Qureshi' });
  expect(sara).toBeChecked();
  expect(within(weekly).queryByRole('checkbox', { name: 'Hamza Ali' })).not.toBeInTheDocument();

  await user.click(sara);
  await user.click(within(weekly).getByRole('button', { name: 'Save' }));
  expect(within(weekly).getByRole('alert')).toHaveTextContent('Choose at least one person to send it to.');

  await user.click(within(weekly).getByRole('checkbox', { name: 'Sara Qureshi' }));
  await user.click(within(weekly).getByRole('button', { name: 'Save' }));
  expect(await within(weekly).findByText('Saved.')).toBeInTheDocument();
  expect(within(weekly).getByText('On')).toBeInTheDocument();
  expect(within(weekly).getByText(/^Next email /)).toBeInTheDocument();

  const [, saved] = await session.api.reports.schedules();
  expect(saved).toMatchObject({ range: 'weekly', enabled: true, recipients: ['u_sara'] });
  expect(new Date(saved!.nextRunAt!).getDay()).toBe(1);
  const audit = await session.api.audit.list({ type: 'admin' });
  expect(audit.items[0]?.summary).toBe('Sara set the weekly report email to 1 person');
});
