import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { Share } from 'react-native';

import { db } from '@/mocks/db';
import { flushQueue, useQueueStore } from '@/offline/queue';

import { restartApp, signedInDevice, startApp } from '../../../../test/app';
import { screenCaptureMock, setCameraPermission } from '../../../../test/nativeMocks';
import { setOnline } from '../../../../test/network';


const setPolicy = (policy: 'off' | 'optional' | 'required') => {
  db.current.orgs.find((o) => o.id === 'org_crescent')!.photoPolicy = policy;
  db.current.settings.org_crescent!.photoPolicy = policy;
};
const pass = (id: string) => db.current.equipment.find((e) => e.id === id)!;
const press = (id: string) => fireEvent.press(screen.getByTestId(id));

/** Fills the driver, vehicle, purpose and one item; photos and submit are left to the test. */
async function fillPass({ plate = 'lea 5521' } = {}) {
  await fireEvent.changeText(await screen.findByTestId('eq-driver-name'), 'Waqas Butt');
  await fireEvent.changeText(screen.getByTestId('eq-driver-cnic'), '3520112345673');
  await fireEvent.changeText(screen.getByTestId('eq-driver-phone'), '0300 1234567');
  await fireEvent.changeText(screen.getByTestId('eq-plate'), plate);
  await fireEvent.press(screen.getByRole('button', { name: 'Truck' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Event setup' }));
  await fireEvent.changeText(screen.getByTestId('eq-item-name'), 'Chairs');
  await press('eq-item-qty-plus');
  await press('eq-item-add');
}

beforeEach(async () => {
  await signedInDevice('imran.shah');
  setCameraPermission('granted');
  setPolicy('optional');
});

describe('equipment pass list', () => {
  it('shows the tabs with counts, searches by plate, driver or number, and filters by direction', async () => {
    await startApp('/equipment');
    expect(await screen.findByTestId('eq-row-eq_1')).toHaveTextContent(/LHR-6620 · EQ-1042.*Asif Khan · 2 items/);
    expect(await screen.findByRole('button', { name: 'Out on site · 1' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Verified · 1' })).toBeOnTheScreen();
    await press('eq-row-eq_1');
    await screen.findByTestId('equipment-number');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

    await fireEvent.press(await screen.findByRole('button', { name: 'Issues · 1' }));
    expect(await screen.findByTestId('eq-row-eq_3')).toHaveTextContent(/ICT-2210.*Issue/);
    await fireEvent.press(screen.getByRole('button', { name: 'Bringing in' }));
    expect(await screen.findByText('No passes in Issues')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Both ways' }));

    await fireEvent.press(screen.getByRole('button', { name: /^Verified/ }));
    await fireEvent.changeText(screen.getByTestId('eq-search'), 'lea5521');
    expect(await screen.findByTestId('eq-row-eq_2')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('eq-search'), 'zzz');
    expect(await screen.findByText('No pass matches “zzz”')).toBeOnTheScreen();
  });

  it('pages through long lists', async () => {
    const base = pass('eq_2');
    for (let i = 0; i < 25; i++) db.current.equipment.push({ ...base, id: `eq_v${i}`, number: `EQ-2${String(i).padStart(3, '0')}`, items: [...base.items] });
    await startApp('/equipment?tab=verified');
    await screen.findByTestId('eq-row-eq_2');
    expect(screen.queryByTestId('eq-row-eq_v24')).toBeNull();
    await press('eq-load-more');
    expect(await screen.findByTestId('eq-row-eq_v24')).toBeOnTheScreen();
  });

  it('shows the empty, error and offline states', async () => {
    db.current.equipment = [];
    const app = await startApp('/equipment');
    expect(await screen.findByText('Nothing here yet. Passes appear when a vehicle with a load enters.')).toBeOnTheScreen();
    setOnline(false);
    await restartApp(app, '/equipment');
    expect((await screen.findAllByTestId('state-offline')).length).toBeGreaterThan(0);
    expect(await screen.findByTestId('state-error', {}, { timeout: 4000 })).toBeOnTheScreen();
  });

  it('hides New equipment pass from no one: every role may create (permission map)', async () => {
    await signedInDevice('hamza.ali');
    await startApp('/equipment');
    expect(await screen.findByTestId('eq-list-new')).toBeOnTheScreen();
  });
});

describe('new equipment pass', () => {
  it('validates, normalizes the plate, issues the pass and opens it with its QR', async () => {
    screenCaptureMock.enableAppSwitcherProtectionAsync.mockClear();
    await startApp('/equipment/new');
    await press('eq-issue');
    expect(await screen.findByText('Enter the driver name.')).toBeOnTheScreen();
    expect(screen.getByText('Add at least one item on the vehicle.')).toBeOnTheScreen();
    expect(screenCaptureMock.enableAppSwitcherProtectionAsync).toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('eq-driver-cnic'), '35201123');
    await fireEvent.changeText(screen.getByTestId('eq-item-name'), '');
    await press('eq-item-add');
    expect(await screen.findByText('Type the item name first.')).toBeOnTheScreen();

    await fillPass();
    expect(screen.getByTestId('eq-driver-cnic')).toHaveProp('value', '35201-1234567-3');
    expect(screen.getByTestId('eq-plate')).toHaveProp('value', 'LEA 5521');
    expect(screen.getByTestId('eq-item-0')).toHaveTextContent(/Chairs.*2/);
    await press('eq-item-0-qty-plus');
    expect(screen.getByTestId('eq-item-0-qty-value')).toHaveTextContent('3');
    await press('eq-people-plus');
    expect(screen.getByTestId('eq-people-value')).toHaveTextContent('2');

    await press('eq-issue');
    expect(await screen.findByText('EQ-1043 issued')).toBeOnTheScreen();
    expect(await screen.findByTestId('eq-qr')).toHaveProp('accessibilityLabel', 'QR code for equipment pass EQ-1043');
    expect(screen.getByTestId('eq-cnic-value')).toHaveTextContent('·····-·······-5673');
    const created = db.current.equipment[0]!;
    expect(created).toMatchObject({ plate: 'LEA-5521', people: 2, vehicleType: 'Truck', purpose: 'Event setup', direction: 'in' });
    expect(created.items.map((i) => [i.name, i.qtyExpected])).toEqual([['Chairs', 3]]);
  });

  it('Required photo policy blocks issuing until the vehicle and the load are photographed', async () => {
    setPolicy('required');
    await startApp('/equipment/new');
    await fillPass();
    expect(await screen.findByTestId('photo-tag-required')).toHaveTextContent('Required');
    await press('eq-issue');
    expect(await screen.findByTestId('eq-photo-error')).toHaveTextContent('Photograph the vehicle and the load first.');
    expect(db.current.equipment).toHaveLength(3);

    await press('photo-tile-vehicle');
    await press('capture-eq-vehicle');
    await waitFor(() => expect(screen.queryByTestId('capture-eq-vehicle')).toBeNull());
    await press('eq-issue');
    expect(await screen.findByTestId('eq-photo-error')).toBeOnTheScreen();
    await press('photo-tile-load');
    await press('capture-eq-load');
    await waitFor(() => expect(screen.queryByTestId('eq-photo-error')).toBeNull());
    await press('eq-issue');
    expect(await screen.findByText('EQ-1043 issued')).toBeOnTheScreen();
    expect(db.current.equipment[0]!.entryPhotoKeys).toHaveLength(2);
  });

  it('Optional lets the user skip the photos; Off hides them', async () => {
    const app = await startApp('/equipment/new');
    await fillPass();
    expect(await screen.findByTestId('photo-tag-optional')).toBeOnTheScreen();
    await press('eq-issue');
    expect(await screen.findByText('EQ-1043 issued')).toBeOnTheScreen();
    setPolicy('off');
    await restartApp(app, '/equipment/new');
    await screen.findByTestId('eq-driver-name');
    expect(screen.queryByTestId('entry-photos')).toBeNull();
    expect(screen.queryByTestId('photo-tag-required')).toBeNull();
  });

  it('is saved offline with its photos, shows Waiting to sync, and is issued when back online', async () => {
    await startApp('/equipment/new');
    await fillPass();
    await press('photo-tile-vehicle');
    await press('capture-eq-vehicle');
    await waitFor(() => expect(screen.queryByTestId('capture-eq-vehicle')).toBeNull());
    setOnline(false);
    await press('eq-issue');
    expect(await screen.findByText('Saved on this phone. The pass is issued when it syncs.')).toBeOnTheScreen();
    expect(await screen.findByTestId('eq-queued-1')).toHaveTextContent(/LEA-5521 · Waqas Butt · 1 items.*Waiting to sync/);
    expect(useQueueStore.getState().items[0]).toMatchObject({ kind: 'equipmentCreate', payload: { photos: [{ uri: expect.stringContaining('pending-photos'), key: null }] } });

    setOnline(true);
    await act(() => flushQueue());
    await waitFor(() => expect(screen.queryByTestId('eq-queued-1')).toBeNull());
    const created = db.current.equipment[0]!;
    expect(created).toMatchObject({ plate: 'LEA-5521', syncedAt: expect.any(String) });
    expect(created.entryPhotoKeys).toHaveLength(1);
  });

  it('shows a server rejection of a queued pass with Retry and Discard', async () => {
    await startApp('/equipment/new');
    await fillPass();
    setOnline(false);
    await press('eq-issue');
    await screen.findByTestId('eq-queued-1');
    // The policy changed to Required before the phone reconnected: the server refuses the pass.
    setPolicy('required');
    setOnline(true);
    await act(() => flushQueue());
    expect(await screen.findByText(/Equipment pass of LEA-5521 · Waqas Butt was not accepted/)).toBeOnTheScreen();
    expect(await screen.findByTestId('eq-queued-1')).toHaveTextContent(/Not synced/);
    await press('sync-banner');
    expect(await screen.findByTestId('sync-reason-1')).toHaveTextContent('This organization needs photos of the vehicle and the load.');
    expect(screen.getByTestId('sync-retry-1')).toBeOnTheScreen();
    await press('sync-discard-1');
    await waitFor(() => expect(useQueueStore.getState().items).toHaveLength(0));
  });
});

describe('equipment pass screen', () => {
  it('reveals the driver ID only on an explicit tap, with an audit entry, and shares without the QR token', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await startApp('/equipment/eq_1');
    expect(await screen.findByTestId('eq-cnic-value')).toHaveTextContent('·····-·······-7781');
    expect(db.current.audit.some((a) => a.targetId === 'eq_1' && a.action === 'id.view')).toBe(false);
    await press('eq-reveal');
    await waitFor(() => expect(screen.getByTestId('eq-cnic-value')).toHaveTextContent('35202-5566778-1'));
    expect(db.current.audit[0]).toMatchObject({ action: 'id.view', type: 'id_access', targetId: 'eq_1' });
    await press('eq-reveal');
    expect(screen.getByTestId('eq-cnic-value')).toHaveTextContent('·····-·······-7781');

    await press('eq-share');
    expect(share.mock.calls[0]![0].message).toMatch(/EQ-1042 for vehicle LHR-6620/);
    expect(share.mock.calls[0]![0].message).not.toContain('qr.eq_1');
    share.mockRestore();
    expect(within(screen.getByTestId('eq-items')).getByTestId('eq-item-it_1')).toHaveTextContent(/Speakers.*4.*–/);
  });

  it('links the pass and the visit both ways; the open pass blocks check-out', async () => {
    await startApp('/visit/v_usman');
    expect(await screen.findByTestId('visit-equipment-open')).toBeOnTheScreen();
    expect(screen.getByTestId('visit-check-out')).toBeDisabled();
    expect(screen.getByTestId('visit-equipment-eq_1')).toHaveTextContent(/EQ-1042.*Out on site/);
    await press('visit-equipment-eq_1');
    expect(await screen.findByTestId('equipment-number')).toHaveTextContent('EQ-1042');
    await press('eq-open-visit');
    expect(await screen.findByTestId('visit-name')).toHaveTextContent('Usman Tariq');
  });

  it('a visit can start an equipment pass that links back to it', async () => {
    await startApp('/visit/v_rina');
    await fireEvent.press(await screen.findByTestId('visit-add-equipment'));
    expect(await screen.findByTestId('eq-new-visit')).toHaveTextContent('With visitor Rina Sari');
    await fillPass();
    await press('eq-issue');
    expect(await screen.findByTestId('eq-open-visit')).toHaveTextContent('Open the visit of Rina Sari');
    expect(db.current.equipment[0]!.visitId).toBe('v_rina');
  });

  it('flags a pass still out after the end of the day', async () => {
    const e = pass('eq_1');
    const yesterday = new Date(Date.now() - 86_400_000);
    yesterday.setHours(9, 0, 0, 0);
    e.createdAt = yesterday.toISOString();
    db.current.settings.org_crescent!.endOfDay = '20:00';
    await startApp('/equipment/eq_1');
    expect(await screen.findByTestId('eq-end-of-day')).toHaveTextContent(/Still out after the end of the day/);
    expect(db.current.alerts.filter((a) => a.type === 'unreturned' && a.targetId === 'eq_1')).toHaveLength(1);
  });

  it('shows the not found error', async () => {
    await startApp('/equipment/eq_missing');
    expect(await screen.findByTestId('state-error')).toHaveTextContent(/We could not find that record/);
  });
});

describe('return check', () => {
  const count = (itemId: string) => `eq-count-${itemId}`;

  it('all counts matching closes the pass as Verified', async () => {
    await startApp('/equipment/eq_1');
    await fireEvent.press(await screen.findByTestId('eq-verify'));
    expect(await screen.findByText('Items 0 of 2 counted')).toBeOnTheScreen();
    await press('eq-return-submit');
    expect(await screen.findByTestId('eq-return-problem')).toHaveTextContent('Count every item first');
    await press(`${count('it_1')}-match`);
    await press(`${count('it_2')}-match`);
    expect(screen.getByTestId(`${count('it_1')}-state`)).toHaveTextContent('Matches the pass');
    await press('eq-return-submit');
    expect(await screen.findByTestId('eq-return-problem')).toHaveTextContent('Answer the three vehicle checks');
    for (const i of [0, 1, 2]) await fireEvent.press(within(screen.getByTestId(`eq-check-${i}`)).getByRole('button', { name: 'Yes' }));
    expect(screen.getByTestId('eq-return-submit')).toHaveTextContent('Verify and close pass');
    await press('eq-return-submit');
    expect(await screen.findByText('EQ-1042 verified')).toBeOnTheScreen();
    expect(await screen.findByTestId('eq-status-verified')).toBeOnTheScreen();
    expect(pass('eq_1').status).toBe('verified');
    expect(screen.queryByTestId('eq-verify')).toBeNull();
  });

  it('a count that differs needs a note, closes as Issue and alerts admins once', async () => {
    await startApp('/equipment/return/eq_1');
    await fireEvent.press(await screen.findByTestId(`${count('it_1')}-match`));
    await press(`${count('it_2')}-qty-minus`);
    await press(`${count('it_2')}-qty-minus`);
    expect(screen.getByTestId(`${count('it_2')}-state`)).toHaveTextContent('Short by 2');
    for (const i of [0, 1, 2]) await fireEvent.press(within(screen.getByTestId(`eq-check-${i}`)).getByRole('button', { name: 'Yes' }));
    expect(screen.getByTestId('eq-return-submit')).toHaveTextContent('Close with discrepancy');
    await press('eq-return-submit');
    expect(await screen.findByText('Add a note about the difference')).toBeOnTheScreen();
    expect(pass('eq_1').status).toBe('out_on_site');
    await fireEvent.changeText(screen.getByTestId('eq-note'), '2 cables left at the hall');
    await press('eq-return-submit');
    await waitFor(() => expect(pass('eq_1').status).toBe('issue'));
    expect(pass('eq_1').items.map((i) => i.qtyReturned)).toEqual([4, 18]);
    const alerts = db.current.alerts.filter((a) => a.type === 'mismatch' && a.targetId === 'eq_1');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.audience).toBe('equipment.reopen');
  });

  it('a partial return keeps the pass open with the remaining items', async () => {
    const app = await startApp('/equipment/return/eq_1');
    await fireEvent.press(await screen.findByTestId(`${count('it_1')}-match`));
    for (let i = 0; i < 5; i++) await press(`${count('it_2')}-qty-minus`);
    for (const i of [0, 1, 2]) await fireEvent.press(within(screen.getByTestId(`eq-check-${i}`)).getByRole('button', { name: 'Yes' }));
    await fireEvent.press(screen.getByRole('switch', { name: 'Partial return' }));
    expect(screen.getByTestId('eq-return-submit')).toHaveTextContent('Save partial return');
    await press('eq-return-submit');
    await waitFor(() => expect(pass('eq_1').returns).toHaveLength(1));
    expect(pass('eq_1')).toMatchObject({ status: 'out_on_site' });
    expect(pass('eq_1').items.map((i) => i.qtyReturned)).toEqual([4, 15]);

    // The next check counts only what is still out.
    await restartApp(app, '/equipment/return/eq_1');
    expect(await screen.findByTestId(count('it_2'))).toHaveTextContent(/Still out 5 of 20/);
    expect(screen.queryByTestId(count('it_1'))).toBeNull();
  });

  it('Required photo policy needs the return photo', async () => {
    setPolicy('required');
    await startApp('/equipment/return/eq_1');
    await fireEvent.press(await screen.findByTestId(`${count('it_1')}-match`));
    await press(`${count('it_2')}-match`);
    for (const i of [0, 1, 2]) await fireEvent.press(within(screen.getByTestId(`eq-check-${i}`)).getByRole('button', { name: 'Yes' }));
    await press('eq-return-submit');
    expect(await screen.findByTestId('eq-return-problem')).toHaveTextContent('Take the return photo first');
    await press('capture-eq-return');
    await screen.findByTestId('capture-eq-return-done');
    await press('eq-return-submit');
    await waitFor(() => expect(pass('eq_1').status).toBe('verified'));
    expect(pass('eq_1').returnPhotoKey).toEqual(expect.any(String));
  });

  it('is saved offline and sent when back online', async () => {
    await startApp('/equipment/return/eq_1');
    await fireEvent.press(await screen.findByTestId(`${count('it_1')}-match`));
    await press(`${count('it_2')}-match`);
    for (const i of [0, 1, 2]) await fireEvent.press(within(screen.getByTestId(`eq-check-${i}`)).getByRole('button', { name: 'Yes' }));
    setOnline(false);
    await press('eq-return-submit');
    expect(await screen.findByText('Return check saved on this phone. It is sent when you are back online.')).toBeOnTheScreen();
    expect(useQueueStore.getState().items[0]).toMatchObject({ kind: 'equipmentReturn', payload: { passId: 'eq_1' } });
    expect(pass('eq_1').status).toBe('out_on_site');

    setOnline(true);
    await act(() => flushQueue());
    await waitFor(() => expect(pass('eq_1').status).toBe('verified'));
    expect(pass('eq_1').returns[0]!.syncedAt).toEqual(expect.any(String));
  });

  it('staff cannot open the return check (permission map)', async () => {
    await signedInDevice('hamza.ali');
    const app = await startApp('/equipment/eq_1');
    await screen.findByTestId('equipment-number');
    expect(screen.queryByTestId('eq-verify')).toBeNull();
    await restartApp(app, '/equipment/return/eq_1');
    expect(await screen.findByTestId('state-not-allowed')).toBeOnTheScreen();
  });
});

describe('re-open', () => {
  it('only an admin can re-open a closed pass, with a reason that is audited', async () => {
    const e = pass('eq_2');
    await startApp('/equipment/eq_2');
    await screen.findByTestId('eq-status-verified');
    expect(screen.queryByTestId('eq-reopen')).toBeNull();
    expect(e.status).toBe('verified');

    await signedInDevice('sara.qureshi');
    await startApp('/equipment/eq_2');
    await fireEvent.press(await screen.findByTestId('eq-reopen'));
    await press('eq-reopen-confirm');
    expect(await screen.findByText('Say why the pass is re-opened.')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByTestId('eq-reopen-reason'), 'Counted at the wrong gate');
    await press('eq-reopen-confirm');
    expect(await screen.findByText('EQ-1039 re-opened')).toBeOnTheScreen();
    expect(await screen.findByTestId('eq-status-out_on_site')).toBeOnTheScreen();
    expect(db.current.audit[0]).toMatchObject({ action: 'equipment.reopen', summary: 'Sara re-opened EQ-1039: Counted at the wrong gate' });
  });
});

describe('organization photo policy', () => {
  it('lets an admin change the photo policy and the end of day, with audit entries', async () => {
    await signedInDevice('sara.qureshi');
    const app = await startApp('/organization');
    expect(await screen.findByTestId('org-photo-note')).toHaveTextContent(/may skip it/);
    await fireEvent.press(screen.getByRole('button', { name: 'Required' }));
    expect(await screen.findByText('Vehicle photos: required')).toBeOnTheScreen();
    await waitFor(() => expect(screen.getByTestId('org-photo-note')).toHaveTextContent(/before a pass can be issued or closed/));
    expect(db.current.settings.org_crescent!.photoPolicy).toBe('required');
    expect(db.current.audit[0]).toMatchObject({ action: 'settings.photo_policy' });

    db.current.settings.org_crescent!.endOfDay = '20:00';
    await restartApp(app, '/organization');
    await fireEvent.press(await screen.findByTestId('org-end-of-day-later'));
    expect(await screen.findByText('End of day set to 20:30')).toBeOnTheScreen();
    expect(db.current.audit[0]).toMatchObject({ action: 'settings.end_of_day' });
  });

  it('is not open to a guard', async () => {
    await startApp('/organization');
    expect(await screen.findByTestId('state-not-allowed')).toBeOnTheScreen();
  });
});
