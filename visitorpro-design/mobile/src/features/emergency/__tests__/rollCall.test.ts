import type { RollCall } from '@/api/schema';
import type { QueueItem } from '@/offline/types';

import { accountedFor, csvFileName, mergeRollCall, rollCallCsv } from '../rollCall';

const rc: RollCall = {
  eventId: 'em_1',
  startedAt: '2026-12-06T10:42:00.000Z',
  startedByName: 'Imran Shah',
  endedAt: null,
  syncedAt: '2026-12-06T10:45:00.000Z',
  entries: [
    { visitId: 'v_a', name: 'Ali, "Junior"', company: 'Acme', hostName: 'Hamza Ali', safe: true, markedByName: 'Imran Shah', markedAt: '2026-12-06T10:44:00.000Z' },
    { visitId: 'v_b', name: 'Bina', company: '', hostName: null, safe: false, markedByName: null, markedAt: null },
  ],
};

const mark = (over: Partial<QueueItem> & { payload: QueueItem['payload'] }): QueueItem => ({
  seq: 1,
  id: 'q1',
  userId: 'u_hamza',
  orgId: 'org_crescent',
  kind: 'markSafe',
  visitId: 'v_b',
  label: 'Bina',
  idempotencyKey: 'k',
  localAt: '2026-12-06T10:50:00.000Z',
  createdAt: '2026-12-06T10:50:00.000Z',
  attempts: 0,
  status: 'pending',
  errorCode: null,
  errorMessage: null,
  ...over,
});

describe('roll call on the phone', () => {
  it('shows marks waiting in the queue on top of the synced list', () => {
    const rows = mergeRollCall(rc, [mark({ payload: { eventId: 'em_1', visitId: 'v_b', safe: true } })], 'Hamza Ali');
    expect(rows[1]).toMatchObject({ safe: true, pending: true, markedByName: 'Hamza Ali', markedAt: '2026-12-06T10:50:00.000Z' });
    expect(rows[0]).toMatchObject({ safe: true, pending: false });
    expect(accountedFor(rows)).toEqual({ accounted: 2, total: 2 });
  });

  it('ignores marks for another emergency, failed marks, and marks older than the synced one', () => {
    const rows = mergeRollCall(
      rc,
      [
        mark({ payload: { eventId: 'em_0', visitId: 'v_b', safe: true } }),
        mark({ status: 'failed', payload: { eventId: 'em_1', visitId: 'v_b', safe: true } }),
        mark({ visitId: 'v_a', localAt: '2026-12-06T10:43:00.000Z', payload: { eventId: 'em_1', visitId: 'v_a', safe: false } }),
      ],
      'Hamza Ali',
    );
    expect(rows.map((r) => [r.safe, r.pending])).toEqual([
      [true, false],
      [false, false],
    ]);
  });

  it('writes a CSV with escaped cells and an empty marker for people not yet safe', () => {
    const csv = rollCallCsv(mergeRollCall(rc, [], 'x'));
    expect(csv.split('\r\n')).toEqual([
      'Name,Company,Host,Status,Marked by,Marked at',
      '"Ali, ""Junior""",Acme,Hamza Ali,Safe,Imran Shah,2026-12-06T10:44:00.000Z',
      'Bina,,,Not yet,,',
      '',
    ]);
  });

  it('names the file after the start time on the phone', () => {
    const d = new Date(rc.startedAt);
    const p = (n: number) => String(n).padStart(2, '0');
    expect(csvFileName(rc.startedAt)).toBe(`roll-call-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.csv`);
  });
});
