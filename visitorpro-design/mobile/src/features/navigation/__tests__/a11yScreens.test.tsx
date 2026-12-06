import { screen } from '@testing-library/react-native';

import { a11yProblems } from '../../../../test/a11yAudit';
import { freshDevice, signedInDevice, startApp } from '../../../../test/app';

/**
 * Milestone 8 accessibility pass: the main screens of each role, audited for screen-reader roles and
 * names, labelled fields and touch-target size.
 */
type Case = [user: string | null, path: string, ready: string];
const CASES: Case[] = [
  [null, '/welcome', 'welcome-screen'],
  [null, '/login', 'login-screen'],
  [null, '/signup', 'signup-screen'],
  [null, '/forgot-password', 'forgot-screen'],
  [null, '/reset-password?token=x', 'reset-screen'],
  ['sara.qureshi', '/home', 'home-manage'],
  ['sara.qureshi', '/team', 'team-list'],
  ['sara.qureshi', '/reports', 'reports-chart'],
  ['sara.qureshi', '/audit', 'audit-list'],
  ['sara.qureshi', '/settings', 'settings-flags'],
  ['sara.qureshi', '/organization', 'org-code'],
  ['sara.qureshi', '/profile', 'profile-logout'],
  ['hamza.ali', '/home', 'home-actions'],
  ['hamza.ali', '/visitors', 'visitor-row-v_rina'],
  ['hamza.ali', '/visit/v_rina', 'visit-check-out'],
  ['hamza.ali', '/passes', 'passes-list'],
  ['hamza.ali', '/pass/p_v_sana', 'pass-qr'],
  ['hamza.ali', '/register', 'register-next'],
  ['hamza.ali', '/prebook', 'prebook-screen'],
  ['hamza.ali', '/alerts', 'alerts-screen'],
  ['imran.shah', '/home', 'home-actions'],
  ['imran.shah', '/scan', 'scan-screen'],
  ['imran.shah', '/equipment', 'eq-list'],
  ['imran.shah', '/equipment/new', 'eq-new-screen'],
  ['imran.shah', '/equipment/eq_1', 'equipment-number'],
  ['imran.shah', '/tools', 'tools-rules'],
  ['imran.shah', '/requests', 'requests-screen'],
  ['imran.shah', '/watchlist', 'watchlist-screen'],
  ['imran.shah', '/emergency', 'emergency-screen'],
];

describe('screen reader and touch audit', () => {
  it.each(CASES)('%s on %s', async (user, path, ready) => {
    if (user) await signedInDevice(user);
    else await freshDevice();
    await startApp(path);
    await screen.findByTestId(ready, {}, { timeout: 4000 });
    expect(a11yProblems()).toEqual([]);
  });
});
