import { randomInt, randomUUID } from 'node:crypto';

import { Injectable, Inject } from '@nestjs/common';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';

import { writeAudit } from '../common/audit';
import { err, isUniqueViolation } from '../common/errors';
import { firstName, iso, parse, text } from '../common/http';
import type { Role } from '../common/permissions';
import { DbService, type Tx } from '../db/db.service';
import { joinRequests, memberships, orgSettings, organizations, sites, users } from '../db/schema';

export const orgTypes = ['office', 'hotel', 'hospital', 'school', 'university', 'factory', 'warehouse', 'residential', 'events'] as const;
export const orgSizes = ['1-10', '11-50', '51-200', '200+'] as const;
export const photoPolicies = ['off', 'optional', 'required'] as const;

export type Site = { id: string; orgId: string; name: string };
export type Organization = {
  id: string;
  name: string;
  code: string;
  type: string;
  size: string;
  photoPolicy: string;
  retentionDays: number;
  sites: Site[];
};
export type MyOrganization = Organization & { role: Role; siteId: string | null };
export type JoinRequest = {
  id: string;
  orgId: string;
  orgName: string;
  userId: string;
  username: string;
  name: string;
  status: 'pending' | 'approved' | 'declined';
  createdAt: string;
};

const createOrg = z.object({
  name: text(120).pipe(z.string().min(1, 'Name is required')),
  type: z.enum(orgTypes),
  size: z.enum(orgSizes),
  siteName: text(120).pipe(z.string().min(1, 'First site is required')),
});
const updateOrg = z.object({
  name: text(120).pipe(z.string().min(1)).optional(),
  type: z.enum(orgTypes).optional(),
  size: z.enum(orgSizes).optional(),
  photoPolicy: z.enum(photoPolicies).optional(),
});
const joinOrg = z.object({ code: text(20).pipe(z.string().min(1, 'Enter the organization code')) });

const orgColumns = {
  id: organizations.id,
  name: organizations.name,
  code: organizations.code,
  type: organizations.type,
  size: organizations.size,
  photoPolicy: organizations.photoPolicy,
  retentionDays: organizations.retentionDays,
};

@Injectable()
export class OrgsService {
  constructor(@Inject(DbService) private readonly db: DbService) {}

  /** Organizations with their sites. Row-level security limits them to the caller's. */
  async load(tx: Tx, ids: string[]): Promise<Map<string, Organization>> {
    if (!ids.length) return new Map();
    const orgs = await tx.select(orgColumns).from(organizations).where(inArray(organizations.id, ids));
    const siteRows = await tx
      .select({ id: sites.id, orgId: sites.orgId, name: sites.name })
      .from(sites)
      .where(inArray(sites.orgId, ids))
      .orderBy(asc(sites.createdAt), asc(sites.id));
    return new Map(orgs.map((o) => [o.id, { ...o, sites: siteRows.filter((s) => s.orgId === o.id) }]));
  }

  async create(body: unknown): Promise<MyOrganization> {
    const input = parse(createOrg, body);
    const { tx, userId } = this.db.ctx();
    const id = randomUUID();
    // The new organization becomes this transaction's tenant, so its rows pass the policies.
    await this.db.setOrg(tx, id);
    try {
      await tx.insert(organizations).values({
        id,
        name: input.name,
        code: await this.freshCode(tx, input.name),
        type: input.type,
        size: input.size,
        photoPolicy: 'optional',
        retentionDays: 90,
      });
    } catch (e) {
      if (isUniqueViolation(e, 'organizations_name_key')) throw err.of(409, 'org_name_taken', 'An organization with this name already exists');
      throw e;
    }
    await tx.insert(sites).values({ orgId: id, name: input.siteName });
    await tx.insert(memberships).values({ orgId: id, userId, role: 'admin', siteId: null, active: true });
    await tx.insert(orgSettings).values({
      orgId: id,
      requireIdScan: true,
      requirePhoto: false,
      hostApproval: true,
      consent: true,
      overstayAlerts: true,
      watchlistScreening: true,
      endOfDay: '20:00',
    });
    const org = (await this.load(tx, [id])).get(id)!;
    return { ...org, role: 'admin', siteId: null };
  }

  async mine(): Promise<MyOrganization[]> {
    const { tx, userId } = this.db.ctx();
    const mine = await tx
      .select({ orgId: memberships.orgId, role: memberships.role, siteId: memberships.siteId })
      .from(memberships)
      .where(and(eq(memberships.userId, userId), eq(memberships.active, true)))
      .orderBy(asc(memberships.createdAt));
    const orgs = await this.load(tx, mine.map((m) => m.orgId));
    return mine.flatMap((m) => {
      const org = orgs.get(m.orgId);
      return org ? [{ ...org, role: m.role as Role, siteId: m.siteId }] : [];
    });
  }

  async update(pathId: string, body: unknown): Promise<Organization> {
    const { tx, orgId, userId } = this.db.orgCtx();
    if (pathId !== orgId) throw err.wrongOrg('X-Org-Id does not match the organization');
    const input = parse(updateOrg, body);
    if (Object.keys(input).length) {
      try {
        await tx.update(organizations).set(input).where(eq(organizations.id, orgId));
      } catch (e) {
        if (isUniqueViolation(e, 'organizations_name_key')) throw err.of(409, 'org_name_taken', 'An organization with this name already exists');
        throw e;
      }
      const actor = await this.actorName(tx, userId);
      await writeAudit(tx, { orgId, actorId: userId, action: 'org.update', type: 'admin', targetType: 'org', targetId: orgId, summary: `${actor} updated the organization` });
    }
    return (await this.load(tx, [orgId])).get(orgId)!;
  }

  /** A new join code; the old one stops working at once. */
  async newCode(pathId: string): Promise<{ code: string }> {
    const { tx, orgId, userId } = this.db.orgCtx();
    if (pathId !== orgId) throw err.wrongOrg('X-Org-Id does not match the organization');
    const [org] = await tx.select({ name: organizations.name, code: organizations.code }).from(organizations).where(eq(organizations.id, orgId));
    const code = await this.freshCode(tx, org!.name, org!.code);
    await tx.update(organizations).set({ code }).where(eq(organizations.id, orgId));
    const actor = await this.actorName(tx, userId);
    await writeAudit(tx, { orgId, actorId: userId, action: 'org.code', type: 'admin', targetType: 'org', targetId: orgId, summary: `${actor} made a new join code` });
    return { code };
  }

  async join(body: unknown): Promise<JoinRequest> {
    const input = parse(joinOrg, body);
    const { tx, userId } = this.db.ctx();
    const { rows } = await tx.execute<{ id: string; name: string }>(sql`select * from app.org_by_code(${input.code})`);
    const org = rows[0];
    if (!org) throw err.of(404, 'invalid_code', 'That organization code is not valid');
    const [member] = await tx
      .select({ active: memberships.active })
      .from(memberships)
      .where(and(eq(memberships.orgId, org.id), eq(memberships.userId, userId)));
    if (member) throw err.conflict('You are already a member');
    const [pending] = await tx
      .select({ id: joinRequests.id })
      .from(joinRequests)
      .where(and(eq(joinRequests.orgId, org.id), eq(joinRequests.userId, userId), eq(joinRequests.status, 'pending')));
    if (pending) throw err.conflict('Your request is waiting for an admin');
    const [row] = await tx.insert(joinRequests).values({ orgId: org.id, userId }).returning();
    const [me] = await tx.select({ username: users.username, name: users.name }).from(users).where(eq(users.id, userId));
    return this.toJoinRequest(row!, org.name, me!);
  }

  async myJoinRequests(): Promise<JoinRequest[]> {
    const { tx, userId } = this.db.ctx();
    const rows = await tx
      .select({ jr: joinRequests, username: users.username, name: users.name, orgName: sql<string>`app.org_name(${joinRequests.orgId})` })
      .from(joinRequests)
      .innerJoin(users, eq(users.id, joinRequests.userId))
      .where(eq(joinRequests.userId, userId))
      .orderBy(desc(joinRequests.createdAt));
    return rows.map((r) => this.toJoinRequest(r.jr, r.orgName ?? '', r));
  }

  toJoinRequest(jr: typeof joinRequests.$inferSelect, orgName: string, who: { username: string; name: string }): JoinRequest {
    return {
      id: jr.id,
      orgId: jr.orgId,
      orgName,
      userId: jr.userId,
      username: who.username,
      name: who.name,
      status: jr.status as JoinRequest['status'],
      createdAt: iso(jr.createdAt)!,
    };
  }

  async actorName(tx: Tx, userId: string): Promise<string> {
    const [u] = await tx.select({ name: users.name }).from(users).where(eq(users.id, userId));
    return firstName(u?.name ?? 'Someone');
  }

  /** PREFIX-1234 from the name's first letters; not used by any organization (checked across tenants). */
  private async freshCode(tx: Tx, name: string, avoid?: string): Promise<string> {
    const prefix = (name.toUpperCase().replace(/[^A-Z]/g, '') + 'ORG').slice(0, 3);
    for (let i = 0; i < 20; i++) {
      const code = `${prefix}-${randomInt(1000, 10000)}`;
      if (code === avoid) continue;
      const { rows } = await tx.execute(sql`select 1 from app.org_by_code(${code})`);
      if (!rows.length) return code;
    }
    throw new Error('Could not find a free join code');
  }
}
