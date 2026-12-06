import type { Member } from '@/api/schema';

import { countByRole, isUsername, memberChangeProblem, normalizeUsername, sortMembers } from '../rules';

const m = (userId: string, role: Member['role'], active = true, name = userId): Member => ({ userId, username: userId, name, role, siteId: null, active });

describe('team rules', () => {
  const team = [m('sara', 'admin', true, 'Sara'), m('hamza', 'staff', true, 'Hamza'), m('zoya', 'staff', false, 'Zoya'), m('imran', 'guard', true, 'Imran')];

  it('counts members per role, disabled ones included', () => {
    expect(countByRole(team)).toEqual({ admin: 1, staff: 2, guard: 1 });
    expect(countByRole([])).toEqual({ admin: 0, staff: 0, guard: 0 });
  });

  it('sorts admins, then staff, then guards, by name inside a role', () => {
    expect(sortMembers([team[3]!, team[2]!, team[1]!, team[0]!]).map((x) => x.name)).toEqual(['Sara', 'Hamza', 'Zoya', 'Imran']);
  });

  it('refuses changes to yourself', () => {
    expect(memberChangeProblem(team[0]!, { role: 'staff' }, team, 'sara')).toBe('self');
    expect(memberChangeProblem(team[1]!, { active: false }, team, 'hamza')).toBe('self');
  });

  it.each([
    ['demoting', { role: 'staff' as const }],
    ['switching off', { active: false }],
    ['removing', { remove: true as const }],
  ])('keeps the last active admin: refuses %s them', (_label, change) => {
    expect(memberChangeProblem(team[0]!, change, team, 'someone-else')).toBe('lastAdmin');
  });

  it('allows the change when another active admin remains, and ignores disabled admins', () => {
    const two = [...team, m('ali', 'admin')];
    expect(memberChangeProblem(team[0]!, { role: 'guard' }, two, 'ali')).toBeNull();
    const disabledSecond = [...team, m('ali', 'admin', false)];
    expect(memberChangeProblem(team[0]!, { active: false }, disabledSecond, 'ali')).toBe('lastAdmin');
    // Changes that keep the admin an active admin are fine.
    expect(memberChangeProblem(team[0]!, { role: 'admin' }, team, 'x')).toBeNull();
    expect(memberChangeProblem(team[1]!, { remove: true }, team, 'sara')).toBeNull();
  });

  it('normalizes and checks usernames as typed', () => {
    expect(normalizeUsername('  @Imran.Shah ')).toBe('imran.shah');
    expect(isUsername('imran.shah')).toBe(true);
    expect(isUsername('ab')).toBe(false);
    expect(isUsername('has space')).toBe(false);
  });
});
