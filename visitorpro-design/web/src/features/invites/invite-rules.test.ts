import { checkInvite, parseBulk, parseLocalTime, runPool, type InviteDraft } from './invite-rules';

const NOW = new Date(2026, 11, 8, 9, 0).getTime();
const ok: InviteDraft = { name: 'Ali Raza', phone: '0300 1234567', email: '', company: '', purpose: 'Meeting', when: '2026-12-09 10:00', hostId: 'u1', channel: 'sms' };
const hosts = [
  { id: 'u1', name: 'Sara Qureshi' },
  { id: 'u2', name: 'Hamza Ali' },
];

it('reads local times and rejects dates that do not exist', () => {
  expect(parseLocalTime('2026-12-09 10:00')?.getHours()).toBe(10);
  expect(parseLocalTime('2026-12-09T7:05')?.getMinutes()).toBe(5);
  expect(parseLocalTime('2026-12-09T10:00:00Z')?.toISOString()).toBe('2026-12-09T10:00:00.000Z');
  expect(parseLocalTime('2026-02-30 10:00')).toBeNull();
  expect(parseLocalTime('tomorrow')).toBeNull();
});

it('turns a good draft into the API input', () => {
  const { input, problems } = checkInvite(ok, NOW);
  expect(problems).toEqual([]);
  expect(input).toMatchObject({ name: 'Ali Raza', phone: '0300 1234567', channel: 'sms', hostId: 'u1', email: undefined });
  expect(input?.expectedAt).toBe(new Date(2026, 11, 9, 10, 0).toISOString());
});

it('names every problem with the field it belongs to', () => {
  const fields = (d: Partial<InviteDraft>) => checkInvite({ ...ok, ...d }, NOW).problems.map((p) => `${p.field}:${p.message}`);
  expect(fields({ name: ' ', phone: '12345' })).toEqual(['name:invites.err.name', 'phone:invites.err.phone']);
  expect(fields({ channel: 'email' })).toEqual(['email:invites.err.emailNeeded']);
  expect(fields({ channel: 'pigeon' })).toEqual(['channel:invites.err.channel']);
  expect(fields({ when: '2026-12-08 08:00' })).toEqual(['when:invites.err.when']);
  expect(fields({ when: '2027-02-01 08:00' })).toEqual(['when:invites.err.when']);
  expect(fields({ hostId: '' })).toEqual(['hostId:invites.err.host']);
});

it('reads an import file: headers in any case and order, hosts by name, WhatsApp by default', () => {
  const csv = ['Phone,Name,Purpose,Expected At,Host', "'+92 300 1234567,Ali,Meeting,2026-12-09 10:00,hamza ali", '0300 7654321,Sana,Interview,2026-12-09 11:00,', '123,Bad,Meeting,2026-12-09 11:00,Nobody'].join('\n');
  const r = parseBulk(csv, hosts, 'u1', NOW);
  if (!r.ok) throw new Error(r.message);
  expect(r.rows.map((x) => x.line)).toEqual([2, 3, 4]);
  expect(r.rows[0]!.input).toMatchObject({ name: 'Ali', phone: '+92 300 1234567', hostId: 'u2', channel: 'whatsapp' });
  expect(r.rows[1]!.input?.hostId).toBe('u1');
  expect(r.rows[2]!.input).toBeNull();
  expect(r.rows[2]!.problems.map((p) => p.message)).toEqual(['invites.err.phone', 'bulk.unknownHost']);
});

it('refuses files it cannot use', () => {
  expect(parseBulk('name,phone\nAli,0300 1234567', hosts, 'u1', NOW)).toEqual({ ok: false, message: 'bulk.missing', params: { cols: 'purpose, expected_at' } });
  expect(parseBulk('name,phone,purpose,expected_at\n', hosts, 'u1', NOW)).toMatchObject({ ok: false, message: 'bulk.empty' });
  expect(parseBulk('name\n"open', hosts, 'u1', NOW)).toMatchObject({ ok: false, message: 'bulk.readError' });
  const many = ['name,phone,purpose,expected_at', ...Array.from({ length: 201 }, () => 'a,0300 1234567,b,2026-12-09 10:00')].join('\n');
  expect(parseBulk(many, hosts, 'u1', NOW)).toMatchObject({ ok: false, message: 'bulk.tooMany' });
});

it('runs work a few at a time and reports failures without stopping', async () => {
  let active = 0;
  let peak = 0;
  const seen: string[] = [];
  await runPool(
    [1, 2, 3, 4, 5],
    2,
    async (n) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active -= 1;
      if (n === 3) throw new Error('no');
      return n * 10;
    },
    (i, r) => seen.push(`${i}:${r.status}`),
  );
  expect(peak).toBe(2);
  expect(seen.sort()).toEqual(['0:fulfilled', '1:fulfilled', '2:rejected', '3:fulfilled', '4:fulfilled']);
});
