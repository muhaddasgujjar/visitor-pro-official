import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { db } from '@/mocks/db';
import { useGateStore } from '@/offline/gateList';

import { signedInDevice, startApp } from '../../../../test/app';

const sana = () => db.current.passes.find((p) => p.id === 'p_v_sana')!;

describe('revoke a pass (Milestone 7)', () => {
  it('the staff member who issued it revokes with a reason; the pass shows why', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/pass/p_v_sana');
    await fireEvent.press(await screen.findByTestId('pass-revoke'));
    await screen.findByTestId('pass-revoke-sheet');
    await fireEvent.press(screen.getByTestId('pass-revoke-confirm'));
    expect(await screen.findByText('Write why, at least 3 characters.')).toBeOnTheScreen();
    expect(sana().status).toBe('active');

    await fireEvent.changeText(screen.getByTestId('pass-revoke-reason'), 'Interview moved to next week');
    await fireEvent.press(screen.getByTestId('pass-revoke-confirm'));
    expect(await screen.findByText('Pass VP-0472 revoked')).toBeOnTheScreen();
    expect(sana()).toMatchObject({ status: 'revoked', revokedReason: 'Interview moved to next week', revokedBy: 'u_hamza' });
    expect(db.current.audit[0]).toMatchObject({ action: 'pass.revoke', actorName: 'Hamza Ali' });
    expect(await screen.findByTestId('pass-not-usable')).toHaveTextContent('Revoked by Hamza Ali: Interview moved to next week. It will not open the gate.');
    expect(screen.queryByTestId('pass-qr')).toBeNull();
    expect(screen.queryByTestId('pass-revoke')).toBeNull();
    expect(screen.queryByTestId('pass-resend')).toBeNull();
  });

  it('other staff cannot revoke a pass they did not issue', async () => {
    await signedInDevice('maryam.noor');
    await startApp('/pass/p_v_sana');
    expect(await screen.findByTestId('pass-qr')).toBeOnTheScreen();
    expect(screen.queryByTestId('pass-revoke')).toBeNull();
    expect(screen.getByTestId('pass-resend')).toBeOnTheScreen();
  });

  it('a guard revokes at the gate, and the phone drops the pass from its offline gate list', async () => {
    await signedInDevice('imran.shah');
    await startApp('/pass/p_v_sana');
    await fireEvent.press(await screen.findByTestId('pass-revoke'));
    await fireEvent.changeText(await screen.findByTestId('pass-revoke-reason'), 'Visitor on a fake ID');
    await fireEvent.press(screen.getByTestId('pass-revoke-confirm'));
    expect(await screen.findByText('Pass VP-0472 revoked')).toBeOnTheScreen();
    await waitFor(() => expect(useGateStore.getState().lists['u_imran:org_crescent']).toBeDefined());
    expect(useGateStore.getState().lists['u_imran:org_crescent']!.passes.map((p) => p.id)).not.toContain('p_v_sana');
  });
});

describe('resend an invite (Milestone 7)', () => {
  beforeEach(() => signedInDevice('hamza.ali'));

  it('sends again by the channel picked, audited, with the code in the message', async () => {
    await startApp('/pass/p_v_sana');
    await fireEvent.press(await screen.findByTestId('pass-resend'));
    await screen.findByTestId('pass-resend-sheet');
    expect(screen.getByText('Email is not offered: the visitor gave no email address.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Email' })).toBeNull();
    expect(screen.getByRole('button', { name: 'WhatsApp' })).toBeSelected();
    await fireEvent.press(screen.getByRole('button', { name: 'SMS' }));
    await fireEvent.press(screen.getByTestId('pass-resend-send'));
    expect(await screen.findByText('Invite sent again by SMS')).toBeOnTheScreen();
    expect(db.current.messages.at(-1)).toMatchObject({ to: '+92 300 1110003', channel: 'sms', text: expect.stringContaining('VP-0472') });
    expect(db.current.audit[0]).toMatchObject({ action: 'pass.resend', summary: 'Hamza resent pass VP-0472 to Sana Malik by SMS' });
    expect(await screen.findByText('Sent by')).toBeOnTheScreen();
  });

  it('says when WhatsApp failed and SMS was used instead', async () => {
    db.current.visits.find((v) => v.id === 'v_sana')!.visitor.phone = '+92 300 1110000';
    await startApp('/pass/p_v_sana');
    await fireEvent.press(await screen.findByTestId('pass-resend'));
    await fireEvent.press(await screen.findByTestId('pass-resend-send'));
    expect(await screen.findByText('WhatsApp failed, so the invite went by SMS')).toBeOnTheScreen();
  });

  it('a pass already used cannot be resent or revoked', async () => {
    await startApp('/pass/p_v_rina');
    expect(await screen.findByTestId('pass-not-usable')).toBeOnTheScreen();
    expect(screen.queryByTestId('pass-resend')).toBeNull();
    expect(screen.queryByTestId('pass-revoke')).toBeNull();
  });
});
