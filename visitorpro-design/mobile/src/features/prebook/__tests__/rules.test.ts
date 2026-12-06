import { bookingDays, dayKey, dayLabel, prebookSchema, slotToIso, timeSlots } from '../rules';

const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi);

describe('pre-booking days and times', () => {
  it('offers every half hour from 08:00 to 17:30, and only times still ahead today', () => {
    const tomorrow = timeSlots(at(2026, 12, 8), at(2026, 12, 7, 9, 10));
    expect(tomorrow[0]).toBe('08:00');
    expect(tomorrow.at(-1)).toBe('17:30');
    expect(tomorrow).toHaveLength(20);
    expect(timeSlots(at(2026, 12, 7), at(2026, 12, 7, 9, 10)).slice(0, 2)).toEqual(['09:30', '10:00']);
    // A slot that starts now has started.
    expect(timeSlots(at(2026, 12, 7), at(2026, 12, 7, 9, 30))[0]).toBe('10:00');
  });

  it('offers a week from today, starting tomorrow once today has no times left', () => {
    const morning = bookingDays(at(2026, 12, 7, 9));
    expect(morning.map(dayKey)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
    const evening = bookingDays(at(2026, 12, 7, 18));
    expect(evening).toHaveLength(7);
    expect(dayKey(evening[0]!)).toBe('2026-12-08');
    // Across a month end.
    expect(dayKey(bookingDays(at(2026, 12, 30, 19)).at(-1)!)).toBe('2027-01-06');
  });

  it('labels today and tomorrow, and turns a day and slot into an instant', () => {
    const now = at(2026, 12, 7, 9);
    expect(dayLabel(at(2026, 12, 7), now)).toBe('Today');
    expect(dayLabel(at(2026, 12, 8), now)).toBe('Tomorrow');
    expect(new Date(slotToIso('2026-12-08', '10:30')).getTime()).toBe(at(2026, 12, 8, 10, 30).getTime());
  });
});

describe('pre-booking form', () => {
  const valid = { name: 'Nadia Iqbal', phone: '+92 321 5556667', email: '', company: '', hostId: 'u_hamza', purpose: 'Meeting', day: '2026-12-08', time: '10:00', channel: 'whatsapp' as const };
  const errors = (v: object) => {
    const r = prebookSchema.safeParse({ ...valid, ...v });
    return r.success ? {} : Object.fromEntries(r.error.issues.map((i) => [i.path.join('.'), i.message]));
  };

  it('accepts a complete booking', () => {
    expect(errors({})).toEqual({});
  });

  it('needs a valid mobile, a host, a purpose and a time', () => {
    expect(errors({ phone: '12345', hostId: '', purpose: '', time: '' })).toEqual({
      phone: 'Enter a valid mobile number.',
      hostId: expect.any(String),
      purpose: expect.any(String),
      time: 'Pick an arrival time.',
    });
  });

  it('needs an email address only for the email channel, and checks one when given', () => {
    expect(errors({ channel: 'email' })).toEqual({ email: 'Enter an email address to send by email.' });
    expect(errors({ channel: 'sms', email: 'nadia@' })).toEqual({ email: 'Enter a valid email.' });
    expect(errors({ channel: 'email', email: 'nadia@pinelabs.pk' })).toEqual({});
  });
});
