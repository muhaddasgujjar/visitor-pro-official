/**
 * Reports (B6, PRD FR-21 and UC-13): daily, weekly and monthly totals, the same-length period before,
 * and a traffic chart of check-ins; exported as a PDF behind a signed URL.
 *
 * Same numbers as the mock server's buildReport (mobile src/mocks/handlers.ts), with "today" in
 * APP_TIMEZONE instead of the phone's. Daily runs from local midnight to now and compares with the
 * whole of yesterday; weekly is the last 7 days and monthly the last 30, today included.
 */
import { randomUUID } from "node:crypto";

import { Controller, Get, Inject, Injectable, Query } from "@nestjs/common";
import { sql } from "drizzle-orm";

import { Requires } from "../common/decorators";
import { ENV, type Env } from "../config/env";
import { DbService, type Tx } from "../db/db.service";
import { SIGNED_URL_SECONDS, StorageService } from "../files/storage.service";
import { reportPdf } from "./report-pdf";

export const reportRanges = ["daily", "weekly", "monthly"] as const;
export type ReportRange = (typeof reportRanges)[number];

type Totals = {
  visitors: number;
  checkedIn: number;
  checkedOut: number;
  pending: number;
};
export type Report = {
  range: ReportRange;
  from: string;
  to: string;
  totals: Totals;
  previous: Totals;
  traffic: { label: string; count: number }[];
};

const DAYS: Record<ReportRange, number> = { daily: 1, weekly: 7, monthly: 30 };
/** Days per traffic bar: one bar a day for a week, five bars of six days for a month. */
const BUCKET_DAYS: Record<Exclude<ReportRange, "daily">, number> = {
  weekly: 1,
  monthly: 6,
};
/** Daily traffic: two-hour bars from 8 AM (check-ins before 8 AM are not charted, as in the mock). */
const DAILY_LABELS = ["8a", "10a", "12p", "2p", "4p", "6p", "8p", "10p"];

/** The mock reads an unknown range as daily. */
const rangeOf = (raw: unknown): ReportRange =>
  raw === "weekly" || raw === "monthly" ? raw : "daily";

@Injectable()
export class ReportsService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async report(query: Record<string, unknown>): Promise<Report> {
    const { orgId, tx } = this.db.orgCtx();
    return buildReport(tx, orgId, rangeOf(query.range), this.env.APP_TIMEZONE);
  }

  /** The PDF is stored under the organization and handed out by a 60-second signed URL. */
  async export(
    query: Record<string, unknown>,
  ): Promise<{ url: string; expiresIn: number }> {
    const { orgId, tx } = this.db.orgCtx();
    const report = await buildReport(tx, orgId, rangeOf(query.range), this.env.APP_TIMEZONE);
    const { rows } = await tx.execute(
      sql`select name from organizations where id = ${orgId}`,
    );
    const pdf = await reportPdf(
      report,
      String(rows[0]?.name ?? ""),
      this.env.APP_TIMEZONE,
    );
    const key = `reports/${report.range}-${randomUUID()}.pdf`;
    await this.storage.put(orgId, key, pdf, "application/pdf");
    return {
      url: await this.storage.signGet(orgId, key),
      expiresIn: SIGNED_URL_SECONDS,
    };
  }
}

/**
 * The report of a range. Open (the screens): the period runs to now, today included. Closed (the
 * scheduled email, sent the morning after): the same period ending at local midnight today, so daily
 * is the whole of yesterday, weekly the 7 days before today and monthly the 30 before.
 */
export async function buildReport(
  tx: Tx,
  orgId: string,
  range: ReportRange,
  tz: string,
  { closed = false }: { closed?: boolean } = {},
): Promise<Report> {
  const days = DAYS[range];
  // The period's last local midnight, as an instant; the period and the one before it.
  const bounds = await tx.execute(sql`
    with d as (select (date_trunc('day', now() at time zone ${tz}) at time zone ${tz}) - make_interval(days => ${closed ? 1 : 0}) as day0)
    select day0 - make_interval(days => ${days - 1}) as f,
           ${range === "daily" && !closed ? sql`now()` : sql`day0 + interval '1 day'`} as t,
           day0 - make_interval(days => ${2 * days - 1}) as pf
    from d`);
  const b = bounds.rows[0]!;
  const [from, to, prevFrom] = [
    new Date(String(b.f)),
    new Date(String(b.t)),
    new Date(String(b.pf)),
  ];

  const totals = async (a: Date, z: Date): Promise<Totals> => {
    const { rows } = await tx.execute(sql`
      select count(*) filter (where status <> 'declined' and coalesce(in_at, expected_at) >= ${a} and coalesce(in_at, expected_at) < ${z})::int as visitors,
             count(*) filter (where in_at >= ${a} and in_at < ${z})::int as checked_in,
             count(*) filter (where out_at >= ${a} and out_at < ${z})::int as checked_out,
             (select count(*)::int from requests r where r.org_id = ${orgId} and r.status = 'pending' and r.requested_at >= ${a} and r.requested_at < ${z}) as pending
      from visits where org_id = ${orgId}`);
    const r = rows[0] ?? {};
    return {
      visitors: Number(r.visitors ?? 0),
      checkedIn: Number(r.checked_in ?? 0),
      checkedOut: Number(r.checked_out ?? 0),
      pending: Number(r.pending ?? 0),
    };
  };

  let traffic: Report["traffic"];
  if (range === "daily") {
    const { rows } = await tx.execute(sql`
      select floor((extract(hour from in_at at time zone ${tz}) - 8) / 2)::int as i, count(*)::int as n
      from visits where org_id = ${orgId} and in_at >= ${from} and in_at < ${to} group by 1`);
    const counts = new Map(rows.map((r) => [Number(r.i), Number(r.n)]));
    traffic = DAILY_LABELS.map((label, i) => ({
      label,
      count: counts.get(i) ?? 0,
    }));
  } else {
    const bucket = BUCKET_DAYS[range];
    const { rows } = await tx.execute(sql`
      select floor(extract(epoch from (in_at - ${from}::timestamptz)) / ${bucket * 86_400})::int as i, count(*)::int as n
      from visits where org_id = ${orgId} and in_at >= ${from} and in_at < ${to} group by 1`);
    const counts = new Map(rows.map((r) => [Number(r.i), Number(r.n)]));
    const weekday = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      weekday: "short",
    });
    const dayMonth = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      day: "numeric",
      month: "short",
    });
    traffic = Array.from({ length: days / bucket }, (_, i) => {
      // Noon of the bucket's first day, so the label is that local day whatever the offset.
      const start = new Date(
        from.getTime() + i * bucket * 86_400_000 + 12 * 3_600_000,
      );
      return {
        label:
          range === "weekly" ? weekday.format(start) : dayMonth.format(start),
        count: counts.get(i) ?? 0,
      };
    });
  }

  return {
    range,
    from: from.toISOString(),
    to: to.toISOString(),
    totals: await totals(from, to),
    previous: await totals(prevFrom, from),
    traffic,
  };
}

@Controller("reports")
export class ReportsController {
  constructor(
    @Inject(ReportsService) private readonly reports: ReportsService,
  ) {}

  @Requires("reports.view")
  @Get()
  report(@Query() query: Record<string, unknown>) {
    return this.reports.report(query);
  }

  @Requires("reports.view")
  @Get("export")
  export(@Query() query: Record<string, unknown>) {
    return this.reports.export(query);
  }
}
