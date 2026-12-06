import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { db } from '@/mocks/db';
import { mockDecideJoinRequest } from '@/mocks/devtools';
import { useSessionStore } from '@/store/session';

import { signedInDevice, startApp } from '../../../../test/app';
import { JOIN_POLL_MS } from '../JoinScreen';

/** Ali has no organization: onboarding, then "Join with code". */
async function openJoin() {
  const app = await startApp();
  await screen.findByTestId('onboarding-step-profile');
  await fireEvent.press(screen.getByTestId('onboarding-next'));
  await screen.findByTestId('onboarding-step-org');
  await fireEvent.press(screen.getByText('Join with code'));
  await fireEvent.press(screen.getByTestId('onboarding-join'));
  await screen.findByTestId('join-screen');
  return app;
}

async function sendCode(code: string) {
  await fireEvent.changeText(screen.getByTestId('join-code'), code);
  await fireEvent.press(screen.getByTestId('join-submit'));
}

const latestRequest = () => db.current.joinRequests.filter((j) => j.userId === 'u_ali').at(-1)!;

describe('join with an organization code', () => {
  beforeEach(() => signedInDevice('ali.raza'));

  it('starts empty and rejects a code no organization uses', async () => {
    await openJoin();
    expect(await screen.findByText('No requests yet')).toBeOnTheScreen();
    await sendCode('ZZZ-0000');
    expect(await screen.findByTestId('join-error')).toHaveTextContent('No organization uses that code. Check it with your admin.');
    // Badly formed codes are caught before the server.
    await sendCode('hello');
    expect(await screen.findByText('Enter the code as shown, e.g. CTP-4821.')).toBeOnTheScreen();
  });

  it('shows pending, then approved by polling, then opens the organization with the granted role', async () => {
    const app = await openJoin();
    await sendCode('lvh-1180');
    expect(await screen.findByTestId('join-request-pending')).toHaveTextContent(/Request sent to Lakeview Hotel/);
    // While pending the code form is hidden.
    expect(screen.queryByTestId('join-code')).toBeNull();

    // The admin approves on their phone; this screen polls and picks it up.
    await act(async () => {
      mockDecideJoinRequest(latestRequest().id, 'approve', 'guard');
    });
    await act(async () => {
      jest.advanceTimersByTime(JOIN_POLL_MS + 100);
    });
    expect(await screen.findByTestId('join-request-approved')).toHaveTextContent(/You joined Lakeview Hotel/);

    await fireEvent.press(screen.getByTestId('join-open'));
    expect(await screen.findByTestId('home-screen')).toBeOnTheScreen();
    expect(app.getPathname()).toBe('/home');
    const org = useSessionStore.getState().orgs.find((o) => o.id === 'org_lakeview');
    expect(org?.role).toBe('guard');
    // Guard layout from the permission map.
    expect(screen.getByRole('tab', { name: 'Gate' })).toBeOnTheScreen();
  });

  it('shows a declined request and lets the user try another code', async () => {
    await openJoin();
    await sendCode('CTP-4821');
    await screen.findByTestId('join-request-pending');
    await fireEvent.press(screen.getByTestId('dev-decline'));
    expect(await screen.findByTestId('join-request-declined')).toHaveTextContent(/Crescent Tech Park declined your request/);
    expect(screen.getByTestId('join-code')).toBeOnTheScreen();
    await waitFor(() => expect(useSessionStore.getState().orgs).toHaveLength(0));

    await sendCode('LVH-1180');
    expect(await screen.findByTestId('join-request-pending')).toHaveTextContent(/Lakeview Hotel/);
    // Both requests stay listed, newest first.
    expect(screen.getByTestId('join-request-declined')).toBeOnTheScreen();
  });
});
