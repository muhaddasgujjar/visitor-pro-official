/**
 * Visitor requests (B4, UC-08): the pending list, soonest first, and the host's decision. Approving
 * books the visit, issues the pass with a one-time code, sends it to the visitor and tells the gate;
 * declining tells the visitor why. Requests arrive from the visitor link (not part of this API yet).
 */
import { randomUUID } from 'node:crypto';

import { Body, Controller, Get, HttpCode, Inject, Injectable, Param, Post, Query } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { Push } from '../alerts/push';
import { writeAudit } from '../common/audit';
import { err } from '../common/errors';
import { firstName, iso, pageWindow, parse, text, toPage, type Page } from '../common/http';
import { Requires } from '../common/decorators';
import { ENV, type Env } from '../config/env';
import { DbService, isUuid, type Tx } from '../db/db.service';
import { declinedMessage } from '../passes/pass-message';
import { PassesService } from '../passes/passes.service';
import { VisitsService } from '../visits/visits.service';

export type VisitorRequest = {
  id: string;
  visitId: string | null;
  visitorName: string;
  company: string;
  purpose: string;
  hostName: string;
  expectedAt: string;
  requestedAt: string;
  status: 'pending' | 'approved' | 'declined';
  decidedByName: string | null;
  decidedAt: string | null;
  reason: string | null;
  passNumber: string | null;
};

const decisionInput = z.object({ decision: z.string().max(20).optional(), reason: text(500).optional() });

const date = (v: unknown) => (v ? iso(new Date(String(v))) : null);

function toRequest(r: Record<string, unknown>): VisitorRequest {
  return {
    id: String(r.id),
    visitId: (r.visit_id as string | null) ?? null,
    visitorName: String(r.visitor_name),
    company: String(r.company ?? ''),
    purpose: String(r.purpose),
    hostName: String(r.host_user_name ?? r.host_name ?? ''),
    expectedAt: date(r.expected_at)!,
    requestedAt: date(r.requested_at)!,
    status: r.status as VisitorRequest['status'],
    decidedByName: (r.decided_by_name as string | null) ?? null,
    decidedAt: date(r.decided_at),
    reason: (r.reason as string | null) ?? null,
    passNumber: (r.pass_number as string | null) ?? null,
  };
}

@Injectable()
export class RequestsService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(PassesService) private readonly passes: PassesService,
    @Inject(VisitsService) private readonly visits: VisitsService,
    @Inject(Push) private readonly push: Push,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async list(query: Record<string, unknown>): Promise<Page<VisitorRequest>> {
    const { orgId, tx } = this.db.orgCtx();
    const { offset, limit } = pageWindow(query);
    const rows = await this.find(tx, orgId, sql`r.status = 'pending'`, sql`order by r.expected_at, r.id limit ${limit + 1} offset ${offset}`);
    return toPage(rows, offset, limit);
  }

  async decide(requestId: string, body: unknown): Promise<VisitorRequest> {
    const { orgId, tx, userId } = this.db.orgCtx();
    if (!isUuid(requestId)) throw err.notFound('Request not found');
    // Two hosts deciding at once: the lock makes the second see the first's decision.
    const locked = await tx.execute(sql`
      select id, status, visitor_name, phone, company, purpose, host_id, site_id, expected_at
      from requests where org_id = ${orgId} and id = ${requestId} for update`);
    const r = locked.rows[0];
    if (!r) throw err.notFound('Request not found');
    if (r.status !== 'pending') throw err.conflict('This request was already decided');
    const b = parse(decisionInput, body);
    if (b.decision !== 'approve' && b.decision !== 'decline') throw err.validation('Decision must be approve or decline');
    const reason = b.reason ?? '';
    if (b.decision === 'decline' && !reason) throw err.validation('Give a reason for declining');

    const name = String(r.visitor_name);
    const phone = String(r.phone);
    const org = await this.passes.orgName(tx, orgId);
    const actor = firstName(await this.visits.userName(tx, userId));

    if (b.decision === 'approve') {
      const expectedAt = new Date(String(r.expected_at));
      const siteId = String(r.site_id);
      const visitor = await tx.execute(sql`insert into visitors (org_id, name, phone, company) values (${orgId}, ${name}, ${phone}, ${String(r.company ?? '')}) returning id`);
      const visitId = randomUUID();
      await tx.execute(sql`
        insert into visits (id, org_id, visitor_id, host_id, registered_by, site_id, purpose, status, expected_at)
        values (${visitId}, ${orgId}, ${String(visitor.rows[0]!.id)}, ${(r.host_id as string | null) ?? null}, ${userId}, ${siteId}, ${String(r.purpose)}, 'expected', ${expectedAt})`);
      const { pass, code } = await this.passes.issueWithCode(tx, { orgId, visitId, siteId, validFrom: expectedAt, userId });
      await this.passes.sendIssued(tx, orgId, pass.id, code, phone, 'Your visit request was approved. Here is your pass.');
      await tx.execute(sql`
        update requests set status = 'approved', visit_id = ${visitId}, decided_by = ${userId}, decided_at = now(), reason = ${reason || null}
        where org_id = ${orgId} and id = ${requestId}`);
      const time = expectedAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: this.env.APP_TIMEZONE });
      await this.push.toMembers(tx, orgId, 'visit.checkInOut', `Request approved: ${name}`, `Expected ${time}, pass ${pass.number}`, { url: `/visit/${visitId}`, orgId, type: 'request_decided' });
      await writeAudit(tx, { orgId, actorId: userId, action: 'request.approve', type: 'passes', targetType: 'request', targetId: requestId, summary: `${actor} approved the visit of ${name}` });
    } else {
      await this.passes.messageVisitor(tx, orgId, 'whatsapp', { phone, email: null }, declinedMessage(org, name, reason));
      await tx.execute(sql`
        update requests set status = 'declined', decided_by = ${userId}, decided_at = now(), reason = ${reason}
        where org_id = ${orgId} and id = ${requestId}`);
      await this.push.toMembers(tx, orgId, 'visit.checkInOut', `Request declined: ${name}`, reason, { url: '/alerts', orgId, type: 'request_decided' });
      await writeAudit(tx, { orgId, actorId: userId, action: 'request.decline', type: 'passes', targetType: 'request', targetId: requestId, summary: `${actor} declined the visit of ${name}` });
    }
    const [decided] = await this.find(tx, orgId, sql`r.id = ${requestId}`);
    return decided!;
  }

  private async find(tx: Tx, orgId: string, where: ReturnType<typeof sql>, tail = sql``): Promise<VisitorRequest[]> {
    const { rows } = await tx.execute(sql`
      select r.id, r.visit_id, r.visitor_name, r.company, r.purpose, r.host_name, h.name as host_user_name,
             r.expected_at, r.requested_at, r.status, d.name as decided_by_name, r.decided_at, r.reason, p.number as pass_number
      from requests r
      left join users h on h.id = r.host_id
      left join users d on d.id = r.decided_by
      left join lateral (
        select number from passes where passes.org_id = r.org_id and passes.visit_id = r.visit_id order by created_at desc limit 1
      ) p on true
      where r.org_id = ${orgId} and ${where} ${tail}`);
    return rows.map(toRequest);
  }
}

@Controller('requests')
export class RequestsController {
  constructor(@Inject(RequestsService) private readonly requests: RequestsService) {}

  @Requires('request.decide')
  @Get()
  list(@Query() query: Record<string, unknown>) {
    return this.requests.list(query);
  }

  @Requires('request.decide')
  @Post(':requestId/decision')
  @HttpCode(200)
  decide(@Param('requestId') requestId: string, @Body() body: unknown) {
    return this.requests.decide(requestId, body);
  }
}
