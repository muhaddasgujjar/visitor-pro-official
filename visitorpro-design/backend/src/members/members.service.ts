import { Injectable, Inject } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';

import { writeAudit } from '../common/audit';
import { err, isForeignKeyViolation } from '../common/errors';
import { pageWindow, parse, toPage, type Page } from '../common/http';
import { roles, type Role } from '../common/permissions';
import { DbService, isUuid, type Tx } from '../db/db.service';
import { joinRequests, memberships, organizations, sites, users } from '../db/schema';
import { OrgsService, type JoinRequest } from '../orgs/orgs.service';

export type Member = { userId: string; username: string; name: string; role: Role; siteId: string | null; active: boolean };

const siteId = z.string().refine(isUuid, 'siteId is not a site of this organization').nullable();
const addMember = z.object({
  username: z.string().trim().toLowerCase().max(60).transform((s) => s.replace(/^@/, '')),
  role: z.enum(roles, 'Role must be admin, staff or guard'),
  siteId: siteId.optional(),
});
const updateMember = z.object({
  role: z.enum(roles, 'Role must be admin, staff or guard').optional(),
  siteId: siteId.optional(),
  active: z.boolean().optional(),
});
const decision = z.object({
  decision: z.enum(['approve', 'decline'], 'Decision must be approve or decline'),
  role: z.enum(roles).optional(),
});

const memberColumns = {
  userId: memberships.userId,
  username: users.username,
  name: users.name,
  role: memberships.role,
  siteId: memberships.siteId,
  active: memberships.active,
};

@Injectable()
export class MembersService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(OrgsService) private readonly orgs: OrgsService,
  ) {}

  private toMember(m: { userId: string; username: string; name: string; role: string; siteId: string | null; active: boolean }): Member {
    return { userId: m.userId, username: m.username, name: m.name, role: m.role as Role, siteId: m.siteId, active: m.active };
  }

  private async findMember(tx: Tx, orgId: string, userId: string): Promise<Member | null> {
    if (!isUuid(userId)) return null;
    const [m] = await tx
      .select(memberColumns)
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, userId)));
    return m ? this.toMember(m) : null;
  }

  /** Active admins, locked for the rest of the transaction so two demotions cannot race. */
  private async activeAdmins(tx: Tx, orgId: string): Promise<number> {
    const rows = await tx
      .select({ userId: memberships.userId })
      .from(memberships)
      .where(and(eq(memberships.orgId, orgId), eq(memberships.role, 'admin'), eq(memberships.active, true)))
      .for('update');
    return rows.length;
  }

  async list(query: unknown): Promise<Page<Member>> {
    const { tx, orgId } = this.db.orgCtx();
    const { offset, limit } = pageWindow(query);
    const rows = await tx
      .select(memberColumns)
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.orgId, orgId))
      .orderBy(asc(memberships.createdAt), asc(memberships.userId))
      .limit(limit + 1)
      .offset(offset);
    return toPage(rows.map((r) => this.toMember(r)), offset, limit);
  }

  async lookup(query: Record<string, unknown>): Promise<{ username: string; name: string; member: boolean }> {
    const { tx, orgId } = this.db.orgCtx();
    const username = String(query.username ?? '').trim().replace(/^@/, '').toLowerCase();
    const [u] = username ? await tx.select({ id: users.id, username: users.username, name: users.name }).from(users).where(eq(users.username, username)) : [];
    if (!u) throw err.notFound('No account with that username');
    return { username: u.username, name: u.name, member: !!(await this.findMember(tx, orgId, u.id)) };
  }

  async add(body: unknown): Promise<Member> {
    const input = parse(addMember, body);
    const { tx, orgId, userId } = this.db.orgCtx();
    const [target] = await tx.select({ id: users.id, name: users.name }).from(users).where(eq(users.username, input.username));
    if (!target) throw err.notFound('No account with that username');
    if (await this.findMember(tx, orgId, target.id)) throw err.conflict('Already a member');
    try {
      await tx.insert(memberships).values({ orgId, userId: target.id, role: input.role, siteId: input.siteId ?? null, active: true });
    } catch (e) {
      // The composite key (org_id, site_id) refuses a site of another organization.
      if (isForeignKeyViolation(e)) throw err.validation('siteId is not a site of this organization');
      throw e;
    }
    const actor = await this.orgs.actorName(tx, userId);
    await writeAudit(tx, { orgId, actorId: userId, action: 'member.add', type: 'admin', targetType: 'user', targetId: target.id, summary: `${actor} added ${target.name} to the team` });
    return (await this.findMember(tx, orgId, target.id))!;
  }

  async update(memberId: string, body: unknown): Promise<Member> {
    const { tx, orgId, userId } = this.db.orgCtx();
    const m = await this.findMember(tx, orgId, memberId);
    if (!m) throw err.notFound('Member not found');
    const input = parse(updateMember, body);
    const losesAdmin = m.role === 'admin' && m.active && ((input.role && input.role !== 'admin') || input.active === false);
    if (losesAdmin && (await this.activeAdmins(tx, orgId)) < 2) throw err.of(409, 'last_admin', 'Keep at least one admin');
    const set: Partial<typeof memberships.$inferInsert> = { updatedAt: new Date() };
    if (input.role !== undefined) set.role = input.role;
    if (input.siteId !== undefined) set.siteId = input.siteId;
    if (input.active !== undefined) set.active = input.active;
    try {
      await tx.update(memberships).set(set).where(and(eq(memberships.orgId, orgId), eq(memberships.userId, memberId)));
    } catch (e) {
      if (isForeignKeyViolation(e)) throw err.validation('siteId is not a site of this organization');
      throw e;
    }
    // Turning access off signs the person out everywhere (UC-04); their refresh answers member_disabled.
    if (input.active === false && m.active) {
      await tx.execute(sql`select account.revoke_user_sessions(${memberId}::uuid, 'member_disabled')`);
    }
    const actor = await this.orgs.actorName(tx, userId);
    await writeAudit(tx, { orgId, actorId: userId, action: 'member.update', type: 'admin', targetType: 'user', targetId: memberId, summary: `${actor} changed access for ${m.name}` });
    return (await this.findMember(tx, orgId, memberId))!;
  }

  async remove(memberId: string): Promise<void> {
    const { tx, orgId, userId } = this.db.orgCtx();
    const m = await this.findMember(tx, orgId, memberId);
    if (!m) throw err.notFound('Member not found');
    if (m.role === 'admin' && m.active && (await this.activeAdmins(tx, orgId)) < 2) throw err.of(409, 'last_admin', 'Keep at least one admin');
    await tx.delete(memberships).where(and(eq(memberships.orgId, orgId), eq(memberships.userId, memberId)));
    const actor = await this.orgs.actorName(tx, userId);
    await writeAudit(tx, { orgId, actorId: userId, action: 'member.remove', type: 'admin', targetType: 'user', targetId: memberId, summary: `${actor} removed ${m.name}` });
  }

  async joinRequests(query: unknown): Promise<Page<JoinRequest>> {
    const { tx, orgId } = this.db.orgCtx();
    const { offset, limit } = pageWindow(query);
    const rows = await tx
      .select({ jr: joinRequests, username: users.username, name: users.name, orgName: organizations.name })
      .from(joinRequests)
      .innerJoin(users, eq(users.id, joinRequests.userId))
      .innerJoin(organizations, eq(organizations.id, joinRequests.orgId))
      .where(and(eq(joinRequests.orgId, orgId), eq(joinRequests.status, 'pending')))
      .orderBy(asc(joinRequests.createdAt), asc(joinRequests.id))
      .limit(limit + 1)
      .offset(offset);
    return toPage(rows.map((r) => this.orgs.toJoinRequest(r.jr, r.orgName, r)), offset, limit);
  }

  async decide(requestId: string, body: unknown): Promise<JoinRequest> {
    const { tx, orgId, userId } = this.db.orgCtx();
    const [row] = isUuid(requestId)
      ? await tx
          .select({ jr: joinRequests, username: users.username, name: users.name, orgName: organizations.name })
          .from(joinRequests)
          .innerJoin(users, eq(users.id, joinRequests.userId))
          .innerJoin(organizations, eq(organizations.id, joinRequests.orgId))
          .where(and(eq(joinRequests.orgId, orgId), eq(joinRequests.id, requestId)))
          .for('update', { of: joinRequests })
      : [];
    if (!row) throw err.notFound('Request not found');
    if (row.jr.status !== 'pending') throw err.conflict('Request already decided');
    const input = parse(decision, body);
    const status = input.decision === 'approve' ? 'approved' : 'declined';
    const [updated] = await tx
      .update(joinRequests)
      .set({ status, decidedAt: new Date(), decidedBy: userId })
      .where(eq(joinRequests.id, requestId))
      .returning();
    if (status === 'approved') {
      const [first] = await tx.select({ id: sites.id }).from(sites).where(eq(sites.orgId, orgId)).orderBy(asc(sites.createdAt), asc(sites.id)).limit(1);
      await tx
        .insert(memberships)
        .values({ orgId, userId: row.jr.userId, role: input.role ?? 'staff', siteId: first?.id ?? null, active: true })
        .onConflictDoNothing();
      await writeAudit(tx, { orgId, actorId: userId, action: 'member.join', type: 'admin', targetType: 'user', targetId: row.jr.userId, summary: `${row.name} joined ${row.orgName}` });
    }
    return this.orgs.toJoinRequest(updated!, row.orgName, row);
  }
}
