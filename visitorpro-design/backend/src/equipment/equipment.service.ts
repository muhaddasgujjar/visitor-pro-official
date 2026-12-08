/**
 * Vehicle and equipment passes (B5, PRD section 5): list by tab, counts, detail, create, return check
 * (partial returns, three vehicle checks, return photo per policy, a note on any mismatch), re-open,
 * and the audited driver ID reveal.
 *
 * Behaviour follows the mock server (mobile src/mocks/handlers.ts): same checks in the same order,
 * same error codes. The driver's CNIC is protected like a visitor's ID number (contract section 9).
 * The end-of-day sweep for passes still out (`endOfDayFlaggedAt`) runs in the worker (src/worker/sweeps.ts).
 */
import { randomUUID } from 'node:crypto';

import { Body, Controller, Get, HttpCode, Inject, Injectable, Param, Post, Query } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import { AlertsService } from '../alerts/alerts.service';
import { writeAudit } from '../common/audit';
import { ID_REVEAL_LIMIT, OrgScoped, RateLimit, Requires } from '../common/decorators';
import { AppError, err } from '../common/errors';
import { firstName, iso, pageWindow, parse, text, toPage, type Page } from '../common/http';
import { grantFor } from '../common/permissions';
import { DbService, isUuid, type Tx } from '../db/db.service';
import { KeysService } from '../keys/keys.service';
import { localTime, VisitsService } from '../visits/visits.service';

export const EQ_MAX_QTY = 999;
export const EQ_MAX_PEOPLE = 20;
const MAX_PHOTOS = 6;

const CNIC = /^\d{5}-\d{7}-\d$/;
const isValidMobile = (v: string) => /^(\+92|0)3\d{9}$/.test(v.replace(/[\s-]/g, ''));
/** "lea 5521", "LEA5521" and "LEA-5521" are the same plate (mobile src/lib/validation.ts). */
export const normalizePlate = (raw: string) => (raw.toUpperCase().match(/[A-Z]+|\d+/g) ?? []).join('-');
const isValidPlate = (raw: string) => {
  const chars = normalizePlate(raw).replace(/-/g, '');
  return chars.length >= 4 && chars.length <= 10 && /\d/.test(chars);
};

const tabs = ['out', 'verified', 'issues'] as const;
type Tab = (typeof tabs)[number];
const TAB_STATUS: Record<Tab, string> = { out: 'out_on_site', verified: 'verified', issues: 'issue' };

const listQuery = z.object({
  tab: z.enum(tabs, 'tab must be out, verified or issues').optional(),
  direction: z.string().max(10).optional(),
  q: z.string().max(100).optional(),
});

const createInput = z.object({
  visitId: z.string().max(60).optional(),
  driverName: text(120).optional(),
  driverCnic: text(40).optional(),
  phone: text(40).optional(),
  plate: text(20).optional(),
  vehicleType: text(60).optional(),
  people: z.unknown().optional(),
  helper: text(120).optional(),
  purpose: text(200).optional(),
  scenario: text(60).optional(),
  direction: z.unknown().optional(),
  items: z.array(z.object({ name: z.unknown().optional(), qty: z.unknown().optional() })).max(50).optional(),
  entryPhotoKeys: z.array(z.string().max(120)).max(MAX_PHOTOS).optional(),
  at: z.string().max(40).optional(),
});

const returnInput = z.object({
  items: z.array(z.object({ itemId: z.string().max(60), qtyReturned: z.unknown() })).max(50).optional(),
  vehicleChecks: z.unknown().optional(),
  returnPhotoKey: z.string().max(120).optional(),
  note: text(500).optional(),
  driverName: text(120).optional(),
  partial: z.boolean().optional(),
  at: z.string().max(40).optional(),
});

const reopenInput = z.object({ reason: text(500).optional() });

type Item = { id: string; name: string; qtyExpected: number; qtyReturned: number | null };
type Return = {
  at: string;
  byName: string;
  driverName: string | null;
  counts: { itemId: string; qty: number }[];
  vehicleChecks: [boolean, boolean, boolean];
  photoKey: string | null;
  note: string | null;
  partial: boolean;
  syncedAt: string | null;
};

export type EquipmentPass = {
  id: string;
  orgId: string;
  visitId: string | null;
  visitName: string | null;
  number: string;
  qrToken: string;
  driverName: string;
  driverIdMasked: string;
  phone: string;
  plate: string;
  vehicleType: string;
  people: number;
  helper: string | null;
  purpose: string;
  scenario: string | null;
  direction: 'in' | 'out';
  status: 'out_on_site' | 'verified' | 'issue';
  items: Item[];
  entryPhotoKeys: string[];
  returnPhotoKey: string | null;
  note: string | null;
  createdAt: string;
  createdByName: string;
  closedAt: string | null;
  returns: Return[];
  endOfDayFlaggedAt: string | null;
  syncedAt: string | null;
};

/** Internal fields the API never returns. */
type EquipmentRow = EquipmentPass & { createdById: string; driverIdCipher: Buffer; mismatchAlertedAt: Date | null; visitHostId: string | null; visitRegisteredById: string | null };

const date = (v: unknown) => (v ? iso(new Date(String(v))) : null);

@Injectable()
export class EquipmentService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(KeysService) private readonly keys: KeysService,
    @Inject(VisitsService) private readonly visits: VisitsService,
    @Inject(AlertsService) private readonly alerts: AlertsService,
  ) {}

  // ----- reads -----

  async list(query: Record<string, unknown>): Promise<Page<EquipmentPass>> {
    const { orgId, tx } = this.db.orgCtx();
    const q = parse(listQuery, query);
    const { offset, limit } = pageWindow(query);
    const where = sql`${this.search(q.q)}
      ${q.tab ? sql`and e.status = ${TAB_STATUS[q.tab]}` : sql``}
      ${q.direction === 'in' || q.direction === 'out' ? sql`and e.direction = ${q.direction}` : sql``}`;
    const rows = await this.find(tx, orgId, where, sql`order by e.created_at desc, e.id limit ${limit + 1} offset ${offset}`);
    return toPage(rows.map(publicPass), offset, limit);
  }

  async counts(query: Record<string, unknown>): Promise<Record<Tab, number>> {
    const { orgId, tx } = this.db.orgCtx();
    const q = parse(listQuery.pick({ q: true }), query);
    const { rows } = await tx.execute(sql`
      select count(*) filter (where e.status = 'out_on_site')::int as out,
             count(*) filter (where e.status = 'verified')::int as verified,
             count(*) filter (where e.status = 'issue')::int as issues
      from equipment_passes e where e.org_id = ${orgId} and ${this.search(q.q)}`);
    const r = rows[0] ?? {};
    return { out: Number(r.out ?? 0), verified: Number(r.verified ?? 0), issues: Number(r.issues ?? 0) };
  }

  async detail(passId: string): Promise<EquipmentPass> {
    const { orgId, tx } = this.db.orgCtx();
    return publicPass(await this.one(tx, orgId, passId));
  }

  // ----- writes -----

  async create(body: unknown): Promise<EquipmentPass> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const b = parse(createInput, body);
    const cnic = b.driverCnic ?? '';
    if ((b.driverName ?? '').length < 2) throw err.validation('Enter the driver name');
    if (!CNIC.test(cnic)) throw err.validation('CNIC must look like 12345-1234567-1');
    if (!isValidMobile(b.phone ?? '')) throw err.validation('Enter the driver phone number');
    if (!isValidPlate(b.plate ?? '')) throw err.validation('Enter the vehicle number, for example LEA-5521');
    if (!b.vehicleType || !b.purpose) throw err.validation('Vehicle type and purpose are required');
    const people = Number(b.people);
    if (!Number.isInteger(people) || people < 1 || people > EQ_MAX_PEOPLE) throw err.validation(`People in the vehicle: 1 to ${EQ_MAX_PEOPLE}`);
    if (b.direction !== 'in' && b.direction !== 'out') throw err.validation('Pick Bringing in or Taking out');
    const items = b.items ?? [];
    if (items.length === 0) throw err.validation('Add at least one item with a quantity');
    const clean = items.map((i) => ({ name: typeof i.name === 'string' ? i.name.trim().slice(0, 120) : '', qty: i.qty }));
    if (clean.some((i) => !i.name || !Number.isInteger(i.qty) || (i.qty as number) < 1 || (i.qty as number) > EQ_MAX_QTY)) {
      throw err.validation(`Each item needs a name and a quantity from 1 to ${EQ_MAX_QTY}`);
    }
    const photos = (b.entryPhotoKeys ?? []).map((k) => k.trim()).filter(Boolean);
    const policy = await this.photoPolicy(tx, orgId);
    if (policy === 'required' && photos.length < 2) throw new AppError(400, 'equipment_photo_required', 'Photos of the vehicle and the load are required');
    let visitId: string | null = null;
    if (b.visitId) {
      const { rows } = isUuid(b.visitId) ? await tx.execute(sql`select id, status from visits where org_id = ${orgId} and id = ${b.visitId}`) : { rows: [] };
      if (!rows[0]) throw err.notFound('Visit not found');
      if (rows[0].status === 'left' || rows[0].status === 'declined') throw err.conflict('This visit is over');
      visitId = b.visitId;
    }
    // With photos off, keys sent anyway are dropped (mock); otherwise each must be a fresh upload of this organization.
    const kept = policy === 'off' ? [] : photos;
    for (const key of kept) await this.visits.claimUpload(tx, orgId, key, 'equipment_entry', 'entryPhotoKeys');

    const localAt = localTime(b.at);
    const counter = await tx.execute(sql`
      insert into org_counters (org_id, name, value) values (${orgId}, 'equipment', 1001)
      on conflict (org_id, name) do update set value = org_counters.value + 1
      returning value`);
    const number = `EQ-${String(counter.rows[0]!.value)}`;
    const id = randomUUID();
    const driverId = await this.keys.protectId(tx, orgId, cnic);
    const { token } = await this.keys.signQr(tx, orgId, { org: orgId, equipment: id, iat: Math.floor(Date.now() / 1000) });
    const plate = normalizePlate(b.plate!);
    await tx.execute(sql`
      insert into equipment_passes (id, org_id, visit_id, number, qr_token, driver_name, driver_id_cipher, driver_id_hash, driver_id_masked,
                                    phone, plate, vehicle_type, people, helper, purpose, scenario, direction, status, entry_photo_keys,
                                    created_by, created_at, synced_at)
      values (${id}, ${orgId}, ${visitId}, ${number}, ${token}, ${b.driverName!}, ${driverId.cipher}, ${driverId.hash}, ${driverId.masked},
              ${b.phone!}, ${plate}, ${b.vehicleType}, ${people}, ${b.helper || null}, ${b.purpose}, ${b.scenario || null}, ${b.direction},
              'out_on_site', ${sql`array[${sql.join(kept.map((k) => sql`${k}`), sql`, `)}]::text[]`}, ${userId}, ${localAt ?? new Date()}, ${localAt ? new Date() : null})`);
    for (const [position, item] of clean.entries()) {
      await tx.execute(sql`
        insert into equipment_items (org_id, pass_id, name, qty_expected, position) values (${orgId}, ${id}, ${item.name}, ${item.qty as number}, ${position})`);
    }
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'equipment.issue', type: 'passes', targetType: 'equipment', targetId: id,
      summary: `${firstName(await this.visits.userName(tx, userId))} issued equipment pass ${number} for ${plate}`,
    });
    return publicPass(await this.one(tx, orgId, id));
  }

  async returnCheck(passId: string, body: unknown): Promise<EquipmentPass> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const e = await this.one(tx, orgId, passId, true);
    if (e.status !== 'out_on_site') throw err.conflict('This pass is already closed');
    const b = parse(returnInput, body);
    const counts = new Map((b.items ?? []).map((i) => [i.itemId, Number(i.qtyReturned)]));
    const remaining = (i: Item) => i.qtyExpected - (i.qtyReturned ?? 0);
    for (const i of e.items) {
      const n = counts.get(i.id) ?? (remaining(i) === 0 ? 0 : NaN);
      if (!Number.isInteger(n) || n < 0) throw err.validation('Count every item');
      counts.set(i.id, n);
    }
    const checks = b.vehicleChecks;
    if (!Array.isArray(checks) || checks.length !== 3 || checks.some((c) => typeof c !== 'boolean')) throw err.validation('Answer the three vehicle checks');
    const vehicleChecks = checks as [boolean, boolean, boolean];
    const note = b.note || null;
    const left = e.items.map((i) => remaining(i) - (counts.get(i.id) ?? 0));
    // A partial return: nothing extra, every vehicle check passed, and something still out.
    const partial = b.partial === true && left.every((n) => n >= 0) && left.some((n) => n > 0);
    if (b.partial === true && !partial) {
      if (left.some((n) => n < 0)) throw err.validation('More came back than is still out: close the pass instead');
      if (left.every((n) => n === 0)) throw err.validation('Everything is back: close the pass instead');
    }
    if (partial && vehicleChecks.some((c) => !c)) throw err.validation('A failed vehicle check closes the pass as an issue');
    const policy = await this.photoPolicy(tx, orgId);
    const photoKey = (b.returnPhotoKey ?? '').trim();
    if (!partial && policy === 'required' && !photoKey) throw new AppError(400, 'equipment_photo_required', 'A return photo is required');
    const mismatch = !partial && (left.some((n) => n !== 0) || vehicleChecks.some((c) => !c));
    if (mismatch && !note) throw new AppError(400, 'note_required', 'Add a note explaining the difference');

    const keptPhoto = policy === 'off' ? null : photoKey || null;
    if (keptPhoto) await this.visits.claimUpload(tx, orgId, keptPhoto, 'equipment_return', 'returnPhotoKey');
    const localAt = localTime(b.at);
    const at = localAt ?? new Date();
    for (const i of e.items) {
      await tx.execute(sql`update equipment_items set qty_returned = coalesce(qty_returned, 0) + ${counts.get(i.id) ?? 0} where org_id = ${orgId} and id = ${i.id}`);
    }
    const driverName = b.driverName && b.driverName !== e.driverName ? b.driverName : null;
    const countsJson = JSON.stringify(e.items.map((i) => ({ itemId: i.id, qty: counts.get(i.id) ?? 0 })));
    await tx.execute(sql`
      insert into equipment_returns (org_id, pass_id, at, by_user, driver_name, counts, vehicle_checks, photo_key, note, partial, synced_at)
      values (${orgId}, ${e.id}, ${at}, ${userId}, ${driverName}, ${countsJson}::jsonb,
              array[${vehicleChecks[0]}, ${vehicleChecks[1]}, ${vehicleChecks[2]}]::boolean[], ${keptPhoto}, ${note}, ${partial}, ${localAt ? new Date() : null})`);
    const actor = firstName(await this.visits.userName(tx, userId));
    if (partial) {
      await writeAudit(tx, { orgId, actorId: userId, action: 'equipment.partial_return', type: 'passes', targetType: 'equipment', targetId: e.id, summary: `${actor} recorded a partial return on ${e.number}` });
      return publicPass(await this.one(tx, orgId, e.id));
    }
    await tx.execute(sql`
      update equipment_passes set return_photo_key = ${keptPhoto}, note = ${note}, status = ${mismatch ? 'issue' : 'verified'}, closed_at = ${at}
      where org_id = ${orgId} and id = ${e.id}`);
    // UC-24: admins are alerted, once per pass (a re-opened pass closed again does not alert twice).
    if (mismatch && !e.mismatchAlertedAt) {
      await tx.execute(sql`update equipment_passes set mismatch_alerted_at = now() where org_id = ${orgId} and id = ${e.id}`);
      await this.alerts.raise(tx, orgId, { type: 'mismatch', target: { type: 'equipment', id: e.id }, title: `Equipment mismatch on ${e.number}`, body: note ?? '', audience: 'equipment.reopen' });
    }
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'equipment.return', type: 'passes', targetType: 'equipment', targetId: e.id,
      summary: `${actor} closed ${e.number} as ${mismatch ? 'Issue' : 'Verified'}`,
    });
    return publicPass(await this.one(tx, orgId, e.id));
  }

  async reopen(passId: string, body: unknown): Promise<EquipmentPass> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const e = await this.one(tx, orgId, passId, true);
    if (e.status === 'out_on_site') throw err.conflict('This pass is already open');
    const reason = parse(reopenInput, body).reason ?? '';
    if (reason.length < 3) throw new AppError(400, 'note_required', 'Say why the pass is re-opened');
    // The next return check counts what is still out; the history stays.
    await tx.execute(sql`update equipment_passes set status = 'out_on_site', closed_at = null where org_id = ${orgId} and id = ${e.id}`);
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'equipment.reopen', type: 'passes', targetType: 'equipment', targetId: e.id,
      summary: `${firstName(await this.visits.userName(tx, userId))} re-opened ${e.number}: ${reason}`,
    });
    return publicPass(await this.one(tx, orgId, e.id));
  }

  /** The full driver CNIC: audited every time; staff only on passes they issued or for their own visitors. */
  async revealId(passId: string): Promise<{ idNumber: string }> {
    const { orgId, tx, userId, role } = this.db.orgCtx();
    const e = await this.one(tx, orgId, passId);
    if (grantFor(role, 'id.view') === 'own' && e.createdById !== userId && e.visitHostId !== userId && e.visitRegisteredById !== userId) {
      throw err.forbidden('You can only see IDs on passes you issued');
    }
    const idNumber = await this.keys.revealId(tx, orgId, e.driverIdCipher);
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'id.view', type: 'id_access', targetType: 'equipment', targetId: e.id,
      summary: `${firstName(await this.visits.userName(tx, userId))} viewed the driver ID on ${e.number}`,
    });
    return { idNumber };
  }

  // ----- helpers -----

  /** Search by plate (any spacing: "lea 5521" finds LEA-5521), driver or pass number. */
  private search(q: string | undefined): SQL {
    const t = (q ?? '').trim().toLowerCase();
    if (!t) return sql`true`;
    const esc = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
    const like = `%${esc(t)}%`;
    const plate = normalizePlate(t);
    return sql`(lower(e.driver_name) like ${like} or lower(e.number) like ${like}${plate ? sql` or e.plate like ${`%${esc(plate)}%`}` : sql``})`;
  }

  private async photoPolicy(tx: Tx, orgId: string): Promise<string> {
    const { rows } = await tx.execute(sql`select photo_policy from organizations where id = ${orgId}`);
    return String(rows[0]?.photo_policy ?? 'optional');
  }

  private async one(tx: Tx, orgId: string, passId: string, lock = false): Promise<EquipmentRow> {
    if (!isUuid(passId)) throw err.notFound('Equipment pass not found');
    // The return check and re-open lock the pass, so two guards at once see each other's write.
    if (lock) await tx.execute(sql`select 1 from equipment_passes where org_id = ${orgId} and id = ${passId} for update`);
    const [e] = await this.find(tx, orgId, sql`e.id = ${passId}`);
    if (!e) throw err.notFound('Equipment pass not found');
    return e;
  }

  private async find(tx: Tx, orgId: string, where: SQL, tail: SQL = sql``): Promise<EquipmentRow[]> {
    const { rows } = await tx.execute(sql`
      select e.*, c.name as created_by_name, vr.name as visit_name, v.host_id as visit_host_id, v.registered_by as visit_registered_by
      from equipment_passes e
      left join users c on c.id = e.created_by
      left join visits v on v.org_id = e.org_id and v.id = e.visit_id
      left join visitors vr on vr.org_id = v.org_id and vr.id = v.visitor_id
      where e.org_id = ${orgId} and ${where} ${tail}`);
    if (!rows.length) return [];
    const ids = sql.join(rows.map((r) => sql`${String(r.id)}::uuid`), sql`, `);
    const items = await tx.execute(sql`
      select id, pass_id, name, qty_expected, qty_returned from equipment_items
      where org_id = ${orgId} and pass_id in (${ids}) order by position, id`);
    const returns = await tx.execute(sql`
      select r.pass_id, r.at, u.name as by_name, r.driver_name, r.counts, r.vehicle_checks, r.photo_key, r.note, r.partial, r.synced_at
      from equipment_returns r left join users u on u.id = r.by_user
      where r.org_id = ${orgId} and r.pass_id in (${ids}) order by r.at, r.id`);
    const group = <T>(list: Record<string, unknown>[], map: (r: Record<string, unknown>) => T) => {
      const out = new Map<string, T[]>();
      for (const r of list) out.set(String(r.pass_id), [...(out.get(String(r.pass_id)) ?? []), map(r)]);
      return out;
    };
    const itemsBy = group(items.rows, (r): Item => ({
      id: String(r.id), name: String(r.name), qtyExpected: Number(r.qty_expected), qtyReturned: r.qty_returned === null ? null : Number(r.qty_returned),
    }));
    const returnsBy = group(returns.rows, (r): Return => ({
      at: date(r.at)!,
      byName: String(r.by_name ?? ''),
      driverName: (r.driver_name as string | null) ?? null,
      counts: r.counts as Return['counts'],
      vehicleChecks: parseBoolArray(r.vehicle_checks),
      photoKey: (r.photo_key as string | null) ?? null,
      note: (r.note as string | null) ?? null,
      partial: Boolean(r.partial),
      syncedAt: date(r.synced_at),
    }));
    return rows.map((r) => ({
      id: String(r.id),
      orgId: String(r.org_id),
      visitId: (r.visit_id as string | null) ?? null,
      visitName: (r.visit_name as string | null) ?? null,
      number: String(r.number),
      qrToken: String(r.qr_token),
      driverName: String(r.driver_name),
      driverIdMasked: String(r.driver_id_masked),
      phone: String(r.phone),
      plate: String(r.plate),
      vehicleType: String(r.vehicle_type),
      people: Number(r.people),
      helper: (r.helper as string | null) ?? null,
      purpose: String(r.purpose),
      scenario: (r.scenario as string | null) ?? null,
      direction: r.direction as 'in' | 'out',
      status: r.status as EquipmentPass['status'],
      items: itemsBy.get(String(r.id)) ?? [],
      entryPhotoKeys: parseTextArray(r.entry_photo_keys),
      returnPhotoKey: (r.return_photo_key as string | null) ?? null,
      note: (r.note as string | null) ?? null,
      createdAt: date(r.created_at)!,
      createdByName: String(r.created_by_name ?? ''),
      closedAt: date(r.closed_at),
      returns: returnsBy.get(String(r.id)) ?? [],
      endOfDayFlaggedAt: date(r.end_of_day_flagged_at),
      syncedAt: date(r.synced_at),
      createdById: String(r.created_by),
      driverIdCipher: r.driver_id_cipher as Buffer,
      mismatchAlertedAt: r.mismatch_alerted_at ? new Date(String(r.mismatch_alerted_at)) : null,
      visitHostId: (r.visit_host_id as string | null) ?? null,
      visitRegisteredById: (r.visit_registered_by as string | null) ?? null,
    }));
  }
}

/** Postgres arrays arrive parsed (node-postgres) or as '{a,b}' text through some drivers. */
function parseTextArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  if (typeof v === 'string' && v.startsWith('{')) return v.slice(1, -1).split(',').filter(Boolean).map((s) => s.replace(/^"|"$/g, ''));
  return [];
}

function parseBoolArray(v: unknown): [boolean, boolean, boolean] {
  const list = Array.isArray(v) ? v.map((x) => x === true || x === 't') : typeof v === 'string' ? v.slice(1, -1).split(',').map((x) => x === 't' || x === 'true') : [];
  return [list[0] ?? false, list[1] ?? false, list[2] ?? false];
}

/** The public shape: no cipher, creator id or alert bookkeeping. */
function publicPass(e: EquipmentRow): EquipmentPass {
  const { createdById: _c, driverIdCipher: _d, mismatchAlertedAt: _m, visitHostId: _h, visitRegisteredById: _r, ...rest } = e;
  return rest;
}

@Controller('equipment')
export class EquipmentController {
  constructor(@Inject(EquipmentService) private readonly equipment: EquipmentService) {}

  @OrgScoped()
  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.equipment.list(query);
  }

  @Requires('equipment.create')
  @Post()
  @HttpCode(201)
  create(@Body() body: unknown) {
    return this.equipment.create(body);
  }

  // Fixed paths before equipment/:passId.
  @OrgScoped()
  @Get('counts')
  counts(@Query() query: Record<string, unknown>) {
    return this.equipment.counts(query);
  }

  @OrgScoped()
  @Get(':passId')
  detail(@Param('passId') passId: string) {
    return this.equipment.detail(passId);
  }

  @Requires('equipment.verify')
  @Post(':passId/return-check')
  @HttpCode(200)
  returnCheck(@Param('passId') passId: string, @Body() body: unknown) {
    return this.equipment.returnCheck(passId, body);
  }

  @Requires('equipment.reopen')
  @Post(':passId/reopen')
  @HttpCode(200)
  reopen(@Param('passId') passId: string, @Body() body: unknown) {
    return this.equipment.reopen(passId, body);
  }

  @Requires('id.view')
  @Post(':passId/reveal-id')
  @RateLimit(ID_REVEAL_LIMIT)
  @HttpCode(200)
  reveal(@Param('passId') passId: string) {
    return this.equipment.revealId(passId);
  }
}
