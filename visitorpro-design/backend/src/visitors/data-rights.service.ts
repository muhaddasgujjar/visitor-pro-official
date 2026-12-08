/**
 * Visitor data rights (B8, PRD section 9): an admin exports everything the organization holds on a
 * visitor (access request) or erases it (erasure request). Both are audited.
 *
 * Erasure keeps the visits themselves (counts and reports stay right) but removes who the visitor
 * was: name, phone, company, ID number, ID image and photo, the visit's email and scenario details,
 * and the visitor requests made with the same phone. Audit entries are append-only and are kept as
 * they are (the organization's record of who did what). Watchlist entries are separate records and
 * stay. A visitor still on site is checked out first.
 */
import { Body, Controller, Get, HttpCode, Inject, Injectable, Param, Post } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { writeAudit } from '../common/audit';
import { Requires } from '../common/decorators';
import { AppError, err } from '../common/errors';
import { firstName, iso, parse, text } from '../common/http';
import { DbService, isUuid, type Tx } from '../db/db.service';
import { StorageService } from '../files/storage.service';
import { KeysService } from '../keys/keys.service';

const eraseInput = z.object({ reason: text(500) }).strict();

export const ERASED_NAME = 'Erased visitor';

const date = (v: unknown) => (v ? iso(new Date(String(v))) : null);

export type VisitorExport = {
  exportedAt: string;
  visitor: { id: string; name: string; phone: string; company: string; idType: string | null; idNumber: string | null; createdAt: string };
  visits: {
    id: string; purpose: string; status: string; siteName: string | null; hostName: string | null; email: string | null;
    expectedAt: string | null; inAt: string | null; outAt: string | null; consentAt: string | null; consentVersion: string | null; passNumbers: string[];
  }[];
  requests: { id: string; purpose: string; status: string; requestedAt: string; expectedAt: string }[];
  files: { purpose: 'id_image' | 'visitor_photo'; url: string }[];
};

@Injectable()
export class DataRightsService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(KeysService) private readonly keys: KeysService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  async export(visitorId: string): Promise<VisitorExport> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const v = await this.find(tx, orgId, visitorId);
    const visits = await tx.execute(sql`
      select x.id, x.purpose, x.status, s.name as site_name, h.name as host_name, x.email, x.expected_at, x.in_at, x.out_at,
             x.consent_at, x.consent_version,
             coalesce((select array_agg(p.number order by p.created_at) from passes p where p.org_id = x.org_id and p.visit_id = x.id), '{}') as pass_numbers
      from visits x
      left join sites s on s.org_id = x.org_id and s.id = x.site_id
      left join users h on h.id = x.host_id
      where x.org_id = ${orgId} and x.visitor_id = ${v.id}
      order by coalesce(x.in_at, x.expected_at) desc nulls last`);
    const requests = await this.requests(tx, orgId, v.id, String(v.phone));
    const files: VisitorExport['files'] = [];
    if (v.id_image_key) files.push({ purpose: 'id_image', url: await this.storage.signGet(orgId, String(v.id_image_key)) });
    if (v.photo_key) files.push({ purpose: 'visitor_photo', url: await this.storage.signGet(orgId, String(v.photo_key)) });
    const idNumber = v.id_number_cipher ? await this.keys.revealId(tx, orgId, v.id_number_cipher as Buffer) : null;
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'visitor.export', type: 'id_access', targetType: 'visitor', targetId: v.id,
      summary: `${firstName(await this.userName(tx, userId))} exported the data held on ${String(v.name)}`,
    });
    return {
      exportedAt: new Date().toISOString(),
      visitor: {
        id: v.id, name: String(v.name), phone: String(v.phone), company: String(v.company), idType: (v.id_type as string | null) ?? null,
        idNumber, createdAt: date(v.created_at)!,
      },
      visits: visits.rows.map((r) => ({
        id: String(r.id), purpose: String(r.purpose), status: String(r.status),
        siteName: (r.site_name as string | null) ?? null, hostName: (r.host_name as string | null) ?? null, email: (r.email as string | null) ?? null,
        expectedAt: date(r.expected_at), inAt: date(r.in_at), outAt: date(r.out_at), consentAt: date(r.consent_at),
        consentVersion: (r.consent_version as string | null) ?? null, passNumbers: (r.pass_numbers as string[]).map(String),
      })),
      requests: requests.map((r) => ({
        id: String(r.id), purpose: String(r.purpose), status: String(r.status), requestedAt: date(r.requested_at)!, expectedAt: date(r.expected_at)!,
      })),
      files,
    };
  }

  async erase(visitorId: string, body: unknown): Promise<{ visitorId: string; erasedAt: string; visits: number; requests: number; files: number }> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const b = parse(eraseInput, body);
    if (!b.reason) throw err.validation('Give a reason for the erasure');
    const v = await this.find(tx, orgId, visitorId, true);
    const onSite = await tx.execute(sql`select 1 from visits where org_id = ${orgId} and visitor_id = ${v.id} and status = 'on_site' limit 1`);
    if (onSite.rows[0]) throw new AppError(409, 'visitor_on_site', 'This visitor is on site; check them out first');

    const requests = await this.requests(tx, orgId, v.id, String(v.phone));
    const keys = [v.id_image_key, v.photo_key].filter((k): k is string => typeof k === 'string');
    await tx.execute(sql`
      update visitors set name = ${ERASED_NAME}, phone = '', company = '', id_type = null, id_number_cipher = null,
             id_number_hash = null, id_number_masked = null, id_image_key = null, photo_key = null
      where org_id = ${orgId} and id = ${v.id}`);
    const visits = await tx.execute(sql`
      update visits set email = null, scenario_details = null where org_id = ${orgId} and visitor_id = ${v.id} returning id`);
    if (requests.length) {
      const ids = requests.map((r) => String(r.id));
      await tx.execute(sql`
        update requests set visitor_name = ${ERASED_NAME}, phone = '', company = ''
        where org_id = ${orgId} and id in (${sql.join(ids.map((id) => sql`${id}::uuid`), sql`, `)})`);
    }
    for (const key of keys) await tx.execute(sql`update uploads set purged_at = now() where org_id = ${orgId} and key = ${key}`);
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'visitor.erase', type: 'admin', targetType: 'visitor', targetId: v.id,
      // Never the visitor's name: the entry outlives the erasure.
      summary: `${firstName(await this.userName(tx, userId))} erased a visitor's personal data (${visits.rows.length} visits): ${b.reason}`,
    });
    // The files last: the database changes are in place before anything is deleted for good.
    for (const key of keys) await this.storage.remove(orgId, key);
    return { visitorId: v.id, erasedAt: new Date().toISOString(), visits: visits.rows.length, requests: requests.length, files: keys.length };
  }

  private async find(tx: Tx, orgId: string, visitorId: string, lock = false) {
    if (!isUuid(visitorId)) throw err.notFound('Visitor not found');
    const { rows } = await tx.execute(sql`
      select id, name, phone, company, id_type, id_number_cipher, id_image_key, photo_key, created_at
      from visitors where org_id = ${orgId} and id = ${visitorId} ${lock ? sql`for update` : sql``}`);
    if (!rows[0]) throw err.notFound('Visitor not found');
    return rows[0] as Record<string, unknown> & { id: string };
  }

  /** Requests for this visitor's visits, and those made with the same phone that never became a visit. */
  private async requests(tx: Tx, orgId: string, visitorId: string, phone: string) {
    const { rows } = await tx.execute(sql`
      select r.id, r.purpose, r.status, r.requested_at, r.expected_at from requests r
      where r.org_id = ${orgId}
        and (r.visit_id in (select id from visits where org_id = ${orgId} and visitor_id = ${visitorId})
             or (r.visit_id is null and ${phone} <> '' and replace(r.phone, ' ', '') = replace(${phone}, ' ', '')))
      order by r.requested_at desc`);
    return rows;
  }

  private async userName(tx: Tx, userId: string): Promise<string> {
    const { rows } = await tx.execute(sql`select name from users where id = ${userId}`);
    return String(rows[0]?.name ?? '');
  }
}

@Controller('visitors')
export class DataRightsController {
  constructor(@Inject(DataRightsService) private readonly rights: DataRightsService) {}

  @Requires('org.manage')
  @Get(':visitorId/export')
  export(@Param('visitorId') visitorId: string) {
    return this.rights.export(visitorId);
  }

  @Requires('org.manage')
  @Post(':visitorId/erase')
  @HttpCode(200)
  erase(@Param('visitorId') visitorId: string, @Body() body: unknown) {
    return this.rights.erase(visitorId, body);
  }
}
