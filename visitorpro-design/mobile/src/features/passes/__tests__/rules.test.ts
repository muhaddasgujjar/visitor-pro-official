import { canRevoke, defaultResendChannel, revokeReasonOk } from '../rules';

describe('pass revoke and resend rules', () => {
  const active = { status: 'active' as const, issuedById: 'u_hamza' };

  it('admins and guards may revoke any active pass; staff only their own', () => {
    expect(canRevoke('admin', 'u_sara', active)).toBe(true);
    expect(canRevoke('guard', 'u_imran', active)).toBe(true);
    expect(canRevoke('staff', 'u_hamza', active)).toBe(true);
    expect(canRevoke('staff', 'u_maryam', active)).toBe(false);
    expect(canRevoke('staff', null, active)).toBe(false);
  });

  it('a pass that is not active cannot be revoked by anyone', () => {
    for (const status of ['used', 'expired', 'revoked'] as const) expect(canRevoke('admin', 'u_sara', { ...active, status })).toBe(false);
  });

  it('needs a reason of three characters or more', () => {
    expect(revokeReasonOk('  ab ')).toBe(false);
    expect(revokeReasonOk('Host cancelled')).toBe(true);
  });

  it('starts the resend sheet on the channel used last time, when it is still offered', () => {
    expect(defaultResendChannel({ deliveredVia: 'sms', resendChannels: ['whatsapp', 'sms'] })).toBe('sms');
    expect(defaultResendChannel({ deliveredVia: 'email', resendChannels: ['whatsapp', 'sms'] })).toBe('whatsapp');
    expect(defaultResendChannel({ deliveredVia: null, resendChannels: ['whatsapp', 'sms'] })).toBe('whatsapp');
    expect(defaultResendChannel({ deliveredVia: null, resendChannels: [] })).toBeNull();
  });
});
