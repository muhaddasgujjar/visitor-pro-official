import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { resetMockApi, signedIn } from '~/test/harness';
import { renderWith } from '~/test/render';

import { PreRegistrations } from './pre-registrations';

beforeEach(() => resetMockApi());

const pad = (n: number) => String(n).padStart(2, '0');
const local = (d: Date, sep = 'T') => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}${sep}${pad(d.getHours())}:${pad(d.getMinutes())}`;
const tomorrow = () => {
  const d = new Date(Date.now() + 86_400_000);
  d.setHours(10, 0, 0, 0);
  return d;
};

it('checks the form, then sends an invite and lists the visitor as upcoming', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <PreRegistrations />);
  const user = userEvent.setup();
  // The host list loads and the signed-in admin is the default host.
  await waitFor(() => expect(screen.getByLabelText('Meeting')).toHaveDisplayValue('Sara Qureshi'));

  await user.click(screen.getByRole('button', { name: 'Send invite' }));
  expect(screen.getByText("Enter the visitor's name.")).toBeInTheDocument();
  expect(screen.getByLabelText('Mobile number')).toHaveAttribute('aria-invalid', 'true');

  await user.type(screen.getByLabelText('Full name'), 'Zara Iqbal');
  await user.type(screen.getByLabelText('Mobile number'), '0300 5556677');
  await user.type(screen.getByLabelText('Purpose of visit'), 'Audit');
  const when = screen.getByLabelText('Expected at');
  await user.clear(when);
  await user.type(when, local(tomorrow()));
  await user.selectOptions(screen.getByLabelText('Send the pass by'), 'sms');
  await user.click(screen.getByRole('button', { name: 'Send invite' }));

  // SMS is sent by the person at the desk: a link opens it with the number and the code filled in.
  expect(await screen.findByText(/Pass .+ is ready for Zara Iqbal\. Send it on SMS/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Send by SMS' }).getAttribute('href')).toMatch(/^sms:\+923005556677\?body=Your%20visitor%20pass%20.+code%20\d{6}\.$/);
  expect(screen.getByLabelText('Full name')).toHaveValue('');
  const upcoming = screen.getByRole('heading', { name: 'Upcoming visitors' }).closest('section')!;
  expect(await within(upcoming).findByText('Zara Iqbal')).toBeInTheDocument();
});

it('imports a CSV, shows the bad rows, and sends only the good ones', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <PreRegistrations />);
  const user = userEvent.setup();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Choose a CSV file' })).toBeEnabled());

  const at = local(tomorrow(), ' ');
  const csv = ['name,phone,purpose,expected_at,host,channel', `Imran Khan,0300 1112233,Delivery,${at},Hamza Ali,sms`, `Nida Ali,0300 4445566,Interview,${at},,`, `No Phone,,Meeting,${at},,`].join('\n');
  await user.upload(screen.getByLabelText('Choose a CSV file', { selector: 'input' }), new File([csv], 'guests.csv', { type: 'text/csv' }));

  expect(await screen.findByText('2 ready, 1 with problems')).toBeInTheDocument();
  expect(screen.getByText('Enter a mobile number like +92 300 1234567.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Send 2 invites' }));

  expect(await screen.findByText('2 sent, 0 failed.')).toBeInTheDocument();
  expect(screen.getAllByText(/^Pass .+ ready$/)).toHaveLength(2);
  expect(screen.getByRole('link', { name: 'Send by SMS' })).toHaveAttribute('href', expect.stringMatching(/^sms:\+923001112233\?body=/));
  expect(screen.getByRole('link', { name: 'Send on WhatsApp' })).toHaveAttribute('href', expect.stringMatching(/^https:\/\/wa\.me\/923004445566\?text=/));
  expect(screen.queryByRole('button', { name: /Send \d+ invites?/ })).not.toBeInTheDocument();
  const visits = await session.api.visits.list({ status: 'expected', q: 'imran khan' });
  expect(visits.items[0]).toMatchObject({ hostName: 'Hamza Ali', purpose: 'Delivery' });
});

it('says what is wrong with a file it cannot use', async () => {
  const session = await signedIn('sara.qureshi');
  renderWith(session, <PreRegistrations />);
  const user = userEvent.setup();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Choose a CSV file' })).toBeEnabled());
  await user.upload(screen.getByLabelText('Choose a CSV file', { selector: 'input' }), new File(['name,phone\nAli,0300 1234567'], 'x.csv', { type: 'text/csv' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('The file has no purpose, expected_at column.');
});
