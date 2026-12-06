import { actions, allowedActions, can, canFully, grantFor, isAudited, isRole, PERMISSIONS, roles } from '../permissions';

describe('role permission map (PRD section 2)', () => {
  it('defines every action for every role', () => {
    for (const action of actions) {
      for (const role of roles) {
        expect(['full', 'own', 'none']).toContain(PERMISSIONS[action][role]);
      }
    }
  });

  it.each([
    // [action, admin, staff, guard] straight from the PRD permissions table
    ['org.manage', 'full', 'none', 'none'],
    ['members.manage', 'full', 'none', 'none'],
    ['visitor.register', 'full', 'full', 'full'],
    ['request.decide', 'full', 'full', 'none'],
    ['visit.checkInOut', 'full', 'full', 'full'],
    ['id.view', 'full', 'own', 'full'],
    ['equipment.create', 'full', 'full', 'full'],
    ['equipment.verify', 'full', 'none', 'full'],
    ['watchlist.override', 'full', 'none', 'full'],
    ['watchlist.edit', 'full', 'none', 'none'],
    ['reports.view', 'full', 'none', 'none'],
    ['audit.read', 'full', 'none', 'none'],
    ['emergency.start', 'full', 'none', 'full'],
    ['emergency.mark', 'full', 'full', 'full'],
    ['emergency.end', 'full', 'none', 'none'],
    ['equipment.reopen', 'full', 'none', 'none'],
  ] as const)('%s: admin %s, staff %s, guard %s', (action, admin, staff, guard) => {
    expect(grantFor('admin', action)).toBe(admin);
    expect(grantFor('staff', action)).toBe(staff);
    expect(grantFor('guard', action)).toBe(guard);
  });

  it('admin can do everything', () => {
    expect(allowedActions('admin')).toEqual([...actions]);
    expect(actions.every((a) => canFully('admin', a))).toBe(true);
  });

  it('treats limited access as allowed but not full', () => {
    expect(can('staff', 'id.view')).toBe(true);
    expect(canFully('staff', 'id.view')).toBe(false);
    expect(can('guard', 'reports.view')).toBe(false);
  });

  it('audits every ID view', () => {
    expect(isAudited('id.view')).toBe(true);
    expect(isAudited('visit.checkInOut')).toBe(false);
  });

  it('recognises roles', () => {
    expect(isRole('guard')).toBe(true);
    expect(isRole('host')).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});
