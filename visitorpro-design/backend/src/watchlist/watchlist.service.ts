/**
 * Watchlist (B4, UC-11): add and remove people by name or ID number, with a reason. ID numbers are
 * stored encrypted with their keyed hash for matching (contract section 9); the list shows only the
 * masked number, and audit summaries never hold the full one.
 */
import { Body, Controller, Delete, Get, HttpCode, Inject, Injectable, Param, Post, Query } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { writeAudit } from '../common/audit';
import { AppError, err } from '../common/errors';
import { firstName, iso, pageWindow, parse, text, toPage, type Page } from '../common/http';
import { Requires } from '../common/decorators';
import { DbService, isUuid, type Tx } from '../db/db.service';
import { KeysService } from '../keys/keys.service';

export const WATCH_REASONS = {
  banned: 'Banned by management',
  failed_id: 'Failed ID check',
  safety: 'Safety incident',
  other: 'Other',
} as const;
export type WatchReason = keyof typeof WATCH_REASONS;

/** The reason shown: the note for "other", else the reason's label. */
export const reasonText = (code: string, note: string | null) => (code === 'other' && note ? note : (WATCH_REASONS[code as WatchReason] ?? code));

const CNIC = /^\d{5}-\d{7}-\d$/;

const addInput = z.object({
  name: text(120).optional(),
  idNumber: text(40).optional(),
  reason: z.string().max(20).optional(),
  note: text(500).optional(),
});

export type WatchlistEntry = {
  id: string;
  name: string | null;
  idNumberMasked: string | null;
  reasonCode: WatchReason;
  note: string | null;
  reason: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
};

function toEntry(r: Record<string, unknown>): WatchlistEntry {
  const note = (r.note as string | null) ?? null;
  return {
    id: String(r.id),
    name: (r.name as string | null) ?? null,
    idNumberMasked: (r.id_number_masked as string | null) ?? null,
    reasonCode: r.reason_code as WatchReason,
    note,
    reason: reasonText(String(r.reason_code), note),
    createdBy: String(r.created_by),
    createdByName: String(r.created_by_name ?? ''),
    createdAt: iso(new Date(String(r.created_at)))!,
  };
}

@Injectable()
export class WatchlistService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(KeysService) private readonly keys: KeysService,
  ) {}

  async list(query: Record<string, unknown>): Promise<Page<WatchlistEntry>> {
    const { orgId, tx } = this.db.orgCtx();
    const { offset, limit } = pageWindow(query);
    const rows = await this.find(tx, orgId, sql`true`, sql`order by w.created_at desc, w.id limit ${limit + 1} offset ${offset}`);
    return toPage(rows, offset, limit);
  }

  async add(body: unknown): Promise<WatchlistEntry> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const b = parse(addInput, body);
    const name = b.name || null;
    const idNumber = b.idNumber || null;
    const note = b.note || null;
    if (!name && !idNumber) throw err.validation('Add a name or an ID number');
    if (name && name.length < 2) throw err.validation('Enter the full name');
    if (idNumber && !CNIC.test(idNumber) && idNumber.length < 5) throw err.validation('Enter the ID number as shown on the card');
    const code = b.reason;
    if (!code || !(code in WATCH_REASONS)) throw err.validation('Pick a reason');
    if (code === 'other' && !note) throw new AppError(400, 'note_required', 'Say why this person is on the watchlist');

    const id = idNumber ? await this.keys.protectId(tx, orgId, idNumber) : null;
    const { rows } = await tx.execute(sql`
      insert into watchlist (org_id, name, id_hash, id_number_cipher, id_number_masked, reason_code, note, created_by)
      values (${orgId}, ${name}, ${id?.hash ?? null}, ${id?.cipher ?? null}, ${id?.masked ?? null}, ${code}, ${note}, ${userId})
      returning id`);
    const entryId = String(rows[0]!.id);
    const [entry] = await this.find(tx, orgId, sql`w.id = ${entryId}`);
    // The summary names the person or the masked number: never the full ID (PRD section 9).
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'watchlist.add', type: 'admin', targetType: 'watchlist', targetId: entryId,
      summary: `${firstName(await this.userName(tx, userId))} added ${name ?? entry!.idNumberMasked} to the watchlist: ${entry!.reason}`,
    });
    return entry!;
  }

  async remove(entryId: string): Promise<void> {
    const { orgId, tx, userId } = this.db.orgCtx();
    if (!isUuid(entryId)) throw err.notFound('Entry not found');
    const { rows } = await tx.execute(sql`delete from watchlist where org_id = ${orgId} and id = ${entryId} returning name, id_number_masked`);
    const removed = rows[0];
    if (!removed) throw err.notFound('Entry not found');
    // Removed entries stay in the audit log (UC-11).
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'watchlist.remove', type: 'admin', targetType: 'watchlist', targetId: entryId,
      summary: `${firstName(await this.userName(tx, userId))} removed ${String(removed.name ?? removed.id_number_masked)} from the watchlist`,
    });
  }

  private async find(tx: Tx, orgId: string, where: ReturnType<typeof sql>, tail = sql``): Promise<WatchlistEntry[]> {
    const { rows } = await tx.execute(sql`
      select w.id, w.name, w.id_number_masked, w.reason_code, w.note, w.created_by, u.name as created_by_name, w.created_at
      from watchlist w left join users u on u.id = w.created_by
      where w.org_id = ${orgId} and ${where} ${tail}`);
    return rows.map(toEntry);
  }

  private async userName(tx: Tx, userId: string): Promise<string> {
    const { rows } = await tx.execute(sql`select name from users where id = ${userId}`);
    return String(rows[0]?.name ?? '');
  }
}

@Controller('watchlist')
export class WatchlistController {
  constructor(@Inject(WatchlistService) private readonly watchlist: WatchlistService) {}

  @Requires('watchlist.edit')
  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.watchlist.list(query);
  }

  @Requires('watchlist.edit')
  @Post()
  @HttpCode(201)
  add(@Body() body: unknown) {
    return this.watchlist.add(body);
  }

  @Requires('watchlist.edit')
  @Delete(':entryId')
  @HttpCode(204)
  remove(@Param('entryId') entryId: string) {
    return this.watchlist.remove(entryId);
  }
}
