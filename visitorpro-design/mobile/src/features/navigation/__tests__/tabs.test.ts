import { can, roles } from '@/lib/permissions';
import * as permissions from '@/lib/permissions';

import { buildTabs, canOpenTab, TAB_META, type TabKey } from '../tabs';

const keys = (role: (typeof roles)[number]) => {
  const c = buildTabs(role);
  return [...c.left.map((t) => t.key), c.center.key, ...c.right.map((t) => t.key)];
};

describe('role-aware tab bar (from the permission map)', () => {
  it('gives each role the canvas layout', () => {
    expect(keys('admin')).toEqual(['home', 'visitors', 'register', 'team', 'reports']);
    expect(keys('staff')).toEqual(['home', 'visitors', 'register', 'passes', 'alerts']);
    expect(keys('guard')).toEqual(['home', 'visitors', 'scan', 'alerts', 'profile']);
    expect(buildTabs('guard').left.map((t) => t.label)).toEqual(['tabs.gate', 'tabs.onSite']);
  });

  it('never shows a tab whose permission the role lacks', () => {
    const needs: Partial<Record<TabKey, permissions.Action>> = { team: 'members.manage', reports: 'reports.view', passes: 'visitor.register' };
    for (const role of roles) {
      for (const tab of buildTabs(role).right) {
        const action = needs[tab.key];
        if (action) expect(can(role, action)).toBe(true);
      }
    }
    expect(canOpenTab('staff', 'reports')).toBe(false);
    expect(canOpenTab('staff', 'team')).toBe(false);
    expect(canOpenTab('admin', 'reports')).toBe(true);
  });

  it('follows the map when a permission changes, with no role names in the tab code', () => {
    const original = permissions.can;
    const spy = jest.spyOn(permissions, 'can').mockImplementation((role, action) => {
      // Pretend staff were given reports (the old "own activity" row).
      if (role === 'staff' && action === 'reports.view') return true;
      return original(role, action);
    });
    expect(keys('staff')).toEqual(['home', 'visitors', 'register', 'reports', 'passes']);
    spy.mockRestore();
  });

  it('labels every tab through i18n keys', () => {
    for (const meta of Object.values(TAB_META)) expect(meta.label).toMatch(/^tabs\./);
  });
});
