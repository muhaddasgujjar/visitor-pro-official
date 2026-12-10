/**
 * Scheduled report emails (W4): per range, on or off and who gets it. The worker sends each enabled
 * schedule at 07:00 on APP_TIMEZONE after its period closes: daily every morning (yesterday),
 * weekly on Mondays (the 7 days before), monthly on the 1st (the 30 days before).
 *
 * Recipients are active admins of the organization (reports are admin-only), chosen by id; a member
 * who leaves or loses the admin role stops getting it without anyone editing the schedule.
 */
import { Body, Controller, Get, Inject, Injectable, Param, Put } from '@nestjs/common';
import { sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';

import { writeAudit } from '../common/audit';
import { Requires } from '../common/decorators';
import { err } from '../common/errors';
import { firstName, parse } from '../common/http';
import { ENV, type Env } from '../config/env';
import { DbService, type Tx } from '../db/db.service';
import { reportRanges, type ReportRange } from './reports.service';

export type ReportSchedule = {
  range: ReportRange;
  enabled: boolean;
  recipients: string[];
  nextRunAt: string | null;
  lastSentAt: string | null;
};

/** The local hour the emails go out. */
export const SEND_HOUR = 7;
export const MAX_RECIPIENTS = 10;

const STEP: Record<ReportRange, { unit: string; step: string }> = {
  daily: { unit: 'day', step: '1 day' },
  weekly: { unit: 'week', step: '7 days' },
  monthly: { unit: 'month', step: '1 month' },
};

/** The next 07:00 local after now that starts a day, a week (Monday) or a month. */
export function nextRunSql(range: ReportRange, tz: string): SQL {
  const { unit, step } = STEP[range];
  return sql`(select (case when b.base > b.local then b.base else b.base + ${step}::interval end) at time zone ${tz}
    from (select date_trunc(${unit}, l.local) + make_interval(hours => ${SEND_HOUR}) as base, l.local
          from (select now() at time zone ${tz} as local) l) b)`;
}

const RANGE_NAME: Record<ReportRange, string> = { daily: 'daily', weekly: 'weekly', monthly: 'monthly' };

const update = z.object({
  enabled: z.boolean('Say whether the schedule is on'),
  recipients: z
    .array(z.string().regex(/^[0-9a-f-]{36}$/i, 'Recipients are member ids'))
    .max(MAX_RECIPIENTS, `At most ${MAX_RECIPIENTS} recipients`),
});

const asIso = (v: unknown) => (v === null || v === undefined ? null : new Date(String(v)).toISOString());

@Injectable()
export class ReportSchedulesService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async list(): Promise<ReportSchedule[]> {
    const { orgId, tx } = this.db.orgCtx();
    return readSchedules(tx, orgId);
  }

  async put(rawRange: string, body: unknown): Promise<ReportSchedule> {
    const { orgId, tx, userId } = this.db.orgCtx();
    if (!(reportRanges as readonly string[]).includes(rawRange)) throw err.notFound('No such report range');
    const range = rawRange as ReportRange;
    const input = parse(update, body);
    const ids = [...new Set(input.recipients.map((r) => r.toLowerCase()))];
    if (input.enabled && ids.length === 0) throw err.validation('Choose at least one person to send the report to');
    if (ids.length) {
      const { rows } = await tx.execute(sql`
        select user_id from memberships
        where org_id = ${orgId} and active and role = 'admin'
          and user_id = any (string_to_array(${ids.join(',')}, ',')::uuid[])`);
      if (rows.length !== ids.length) throw err.validation('Reports can only go to active admins of this organization');
    }
    const recipients = sql`string_to_array(${ids.join(',')}, ',')::uuid[]`;
    const next = input.enabled ? nextRunSql(range, this.env.APP_TIMEZONE) : sql`null`;
    await tx.execute(sql`
      insert into report_schedules (org_id, range, enabled, recipients, next_run_at, updated_by, updated_at)
      values (${orgId}, ${range}, ${input.enabled}, ${recipients}, ${next}, ${userId}, now())
      on conflict (org_id, range) do update set
        enabled = excluded.enabled, recipients = excluded.recipients, updated_by = excluded.updated_by, updated_at = now(),
        -- Keep the planned time while it stays on, so editing recipients never skips or repeats a send.
        next_run_at = case when excluded.enabled then coalesce(report_schedules.next_run_at, excluded.next_run_at) end`);
    const actor = await tx.execute(sql`select name from users where id = ${userId}`);
    const who = firstName(String(actor.rows[0]?.name ?? ''));
    await writeAudit(tx, {
      orgId,
      actorId: userId,
      action: 'report.schedule',
      type: 'admin',
      targetType: 'report',
      targetId: range,
      summary: input.enabled
        ? `${who} set the ${RANGE_NAME[range]} report email to ${ids.length} ${ids.length === 1 ? 'person' : 'people'}`
        : `${who} turned off the ${RANGE_NAME[range]} report email`,
    });
    const all = await readSchedules(tx, orgId);
    return all.find((s) => s.range === range)!;
  }
}

/** Every range, in order; a range never saved reads as off with nobody. */
export async function readSchedules(tx: Tx, orgId: string): Promise<ReportSchedule[]> {
  const { rows } = await tx.execute(sql`
    select range, enabled, to_jsonb(recipients) as recipients, next_run_at, last_sent_at
    from report_schedules where org_id = ${orgId}`);
  const byRange = new Map(rows.map((r) => [String(r.range), r]));
  return reportRanges.map((range) => {
    const r = byRange.get(range);
    return {
      range,
      enabled: r ? Boolean(r.enabled) : false,
      recipients: r ? (r.recipients as string[]) : [],
      nextRunAt: r ? asIso(r.next_run_at) : null,
      lastSentAt: r ? asIso(r.last_sent_at) : null,
    };
  });
}

@Controller('reports/schedules')
export class ReportSchedulesController {
  constructor(@Inject(ReportSchedulesService) private readonly schedules: ReportSchedulesService) {}

  @Requires('reports.view')
  @Get()
  list() {
    return this.schedules.list();
  }

  @Requires('reports.view')
  @Put(':range')
  put(@Param('range') range: string, @Body() body: unknown) {
    return this.schedules.put(range, body);
  }
}
