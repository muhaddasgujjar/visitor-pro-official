/**
 * The organization's playbook (W5, CLAUDE.md rule 5): the type's playbook (table playbooks, read-only)
 * with the organization's own edits on top (org_playbooks). Every member reads it, because the app's
 * screens are built from it; admins change or reset it.
 *
 * Only the parts an organization runs day to day are editable: visitor purposes, equipment purposes,
 * house rules and scenarios. The label, colour, tagline and live rule belong to the type.
 */
import { Body, Controller, Delete, Get, HttpCode, Inject, Injectable, Put } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { writeAudit } from '../common/audit';
import { OrgScoped, Requires } from '../common/decorators';
import { err } from '../common/errors';
import { firstName, parse } from '../common/http';
import { DbService, type Tx } from '../db/db.service';

type Field = { label: string; placeholder: string };
type Scenario = { id: string; name: string; description: string; equipmentPass: boolean; fields: Field[]; checklist: string[] };
type Rule = { label: string; value: string };

export type Playbook = {
  type: string;
  label: string;
  color: string;
  tagline: string;
  equipmentPasses: boolean;
  equipmentPurposes: string[];
  purposes: string[];
  rules: Rule[];
  live?: unknown;
  scenarios: Scenario[];
};

export type OrgPlaybook = {
  playbook: Playbook;
  /** True when the organization changed its type's defaults. */
  customized: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
};

export const LIMITS = { purposes: 20, rules: 12, scenarios: 20, fields: 8, checklist: 12 } as const;

/** Trimmed text of 1..max characters. */
const line = (max: number, what: string) =>
  z
    .string(`${what} must be text`)
    .transform((s) => s.trim())
    .pipe(z.string().min(1, `${what} cannot be empty`).max(max, `${what} is at most ${max} characters`));

const unique = <T>(key: (x: T) => string, what: string) => (list: T[], ctx: z.RefinementCtx) => {
  const seen = new Set<string>();
  for (const x of list) {
    const k = key(x).toLowerCase();
    if (seen.has(k)) ctx.addIssue({ code: 'custom', message: `${what} "${key(x)}" is listed twice` });
    seen.add(k);
  }
};

const purposeList = (what: string, min: number) =>
  z
    .array(line(60, what), `${what}s must be a list`)
    .min(min, `Keep at least ${min} ${what.toLowerCase()}`)
    .max(LIMITS.purposes, `At most ${LIMITS.purposes} ${what.toLowerCase()}s`)
    .superRefine(unique((s: string) => s, what));

const scenario = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/, 'A scenario id is lowercase letters, digits, dashes and underscores'),
  name: line(60, 'Scenario name'),
  description: z.string().max(160, 'A description is at most 160 characters').transform((s) => s.trim()),
  equipmentPass: z.boolean(),
  fields: z
    .array(z.object({ label: line(40, 'Field name'), placeholder: z.string().max(60, 'An example is at most 60 characters').transform((s) => s.trim()) }))
    .max(LIMITS.fields, `At most ${LIMITS.fields} fields a scenario`),
  checklist: z.array(line(120, 'Checklist item')).max(LIMITS.checklist, `At most ${LIMITS.checklist} checklist items a scenario`),
});

const update = z.object({
  purposes: purposeList('Visit purpose', 1),
  equipmentPurposes: purposeList('Equipment purpose', 0),
  rules: z
    .array(z.object({ label: line(40, 'Rule name'), value: line(120, 'Rule') }))
    .max(LIMITS.rules, `At most ${LIMITS.rules} house rules`),
  scenarios: z
    .array(scenario)
    .min(1, 'Keep at least one scenario')
    .max(LIMITS.scenarios, `At most ${LIMITS.scenarios} scenarios`)
    .superRefine(unique((s: { id: string }) => s.id, 'Scenario id'))
    .superRefine(unique((s: { name: string }) => s.name, 'Scenario')),
});
export type PlaybookUpdate = z.infer<typeof update>;

/** The organization's playbook as the app uses it. */
export async function readOrgPlaybook(tx: Tx, orgId: string): Promise<OrgPlaybook> {
  const { rows } = await tx.execute(sql`
    select o.type, p.scenarios as base_scenarios, p.rules as base,
           op.purposes, op.equipment_purposes, op.rules, op.scenarios, op.updated_at, u.name as updated_by_name
    from organizations o
    join playbooks p on p.type = o.type
    left join org_playbooks op on op.org_id = o.id and op.base_type = o.type
    left join users u on u.id = op.updated_by
    where o.id = ${orgId}`);
  const r = rows[0];
  if (!r) throw err.notFound('Organization not found');
  const base = r.base as Omit<Playbook, 'type' | 'scenarios'>;
  const customized = r.scenarios !== null && r.scenarios !== undefined;
  const playbook: Playbook = {
    ...base,
    type: String(r.type),
    scenarios: r.base_scenarios as Scenario[],
    ...(customized
      ? {
          purposes: r.purposes as string[],
          equipmentPurposes: r.equipment_purposes as string[],
          rules: r.rules as Rule[],
          scenarios: r.scenarios as Scenario[],
        }
      : {}),
  };
  return {
    playbook,
    customized,
    updatedAt: customized ? new Date(String(r.updated_at)).toISOString() : null,
    updatedByName: customized && r.updated_by_name ? String(r.updated_by_name) : null,
  };
}

@Injectable()
export class PlaybookService {
  constructor(@Inject(DbService) private readonly db: DbService) {}

  get(): Promise<OrgPlaybook> {
    const { orgId, tx } = this.db.orgCtx();
    return readOrgPlaybook(tx, orgId);
  }

  async put(body: unknown): Promise<OrgPlaybook> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const input = parse(update, body);
    const json = (v: unknown) => sql`${JSON.stringify(v)}::jsonb`;
    await tx.execute(sql`
      insert into org_playbooks (org_id, base_type, purposes, equipment_purposes, rules, scenarios, updated_by, updated_at)
      select ${orgId}, o.type, ${json(input.purposes)}, ${json(input.equipmentPurposes)}, ${json(input.rules)}, ${json(input.scenarios)}, ${userId}, now()
      from organizations o where o.id = ${orgId}
      on conflict (org_id) do update set
        base_type = excluded.base_type, purposes = excluded.purposes, equipment_purposes = excluded.equipment_purposes,
        rules = excluded.rules, scenarios = excluded.scenarios, updated_by = excluded.updated_by, updated_at = now()`);
    await this.audit(tx, orgId, userId, 'playbook.update', (who) => `${who} updated the playbook: ${input.scenarios.length} scenarios, ${input.purposes.length} visit purposes`);
    return readOrgPlaybook(tx, orgId);
  }

  async reset(): Promise<OrgPlaybook> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const { rows } = await tx.execute(sql`delete from org_playbooks where org_id = ${orgId} returning org_id`);
    if (rows.length) await this.audit(tx, orgId, userId, 'playbook.reset', (who) => `${who} reset the playbook to the defaults`);
    return readOrgPlaybook(tx, orgId);
  }

  private async audit(tx: Tx, orgId: string, userId: string, action: string, summary: (who: string) => string) {
    const actor = await tx.execute(sql`select name from users where id = ${userId}`);
    await writeAudit(tx, {
      orgId,
      actorId: userId,
      action,
      type: 'admin',
      targetType: 'org',
      targetId: orgId,
      summary: summary(firstName(String(actor.rows[0]?.name ?? ''))),
    });
  }
}

@Controller('playbook')
export class PlaybookController {
  constructor(@Inject(PlaybookService) private readonly playbooks: PlaybookService) {}

  /** Every member: the app builds its screens from it. */
  @OrgScoped()
  @Get()
  get() {
    return this.playbooks.get();
  }

  @Requires('org.manage')
  @Put()
  put(@Body() body: unknown) {
    return this.playbooks.put(body);
  }

  @Requires('org.manage')
  @Delete()
  @HttpCode(200)
  reset() {
    return this.playbooks.reset();
  }
}
