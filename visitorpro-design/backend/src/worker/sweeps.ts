import { Inject, Injectable, Logger } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import { AlertsService } from '../alerts/alerts.service';
import { ENV, type Env } from '../config/env';
import { StorageService } from '../files/storage.service';
import { safeError } from '../delivery/safe-error';
import { reportEmail } from '../reports/report-email';
import { reportPdf } from '../reports/report-pdf';
import { buildReport, type ReportRange } from '../reports/reports.service';
import { nextRunSql } from '../reports/schedules';
import { WorkerDb } from './worker-db';

/** Report PDFs are fetched within a minute of the export (signed URLs last 60 s); an hour is plenty. */
export const REPORT_PDF_HOURS = 1;

/**
 * The scheduled jobs, each run once per organization inside that organization (WorkerDb.inOrg):
 * - overstay alerts (PRD: overdue passes): a visitor still on site after the pass window ends gets
 *   one alert, when the organization's setting is on (the same rule as the app's mock server);
 * - end of day (PRD section 5): an equipment pass still out after the end-of-day time of the day it
 *   was issued is flagged once, with one alert to those who verify returns;
 * - ID image retention (organizations.retention_days): older ID images are deleted from storage and
 *   the visitor no longer points at them;
 * - report PDFs older than an hour are deleted;
 * - scheduled report emails (report_schedules) go out once their time has come.
 * One organization failing does not stop the others.
 */
@Injectable()
export class Sweeps {
  private readonly log = new Logger('Sweeps');

  constructor(
    @Inject(WorkerDb) private readonly wdb: WorkerDb,
    @Inject(AlertsService) private readonly alerts: AlertsService,
    @Inject(StorageService) private readonly storage: StorageService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Every minute: overstays and end of day. */
  async alertsSweep(): Promise<number> {
    return this.eachOrg('alert sweep', async (orgId) => (await this.overstays(orgId)) + (await this.endOfDay(orgId)));
  }

  /** Nightly: ID image retention. */
  async retentionSweep(): Promise<number> {
    return this.eachOrg('retention', (orgId) => this.idImageRetention(orgId));
  }

  /** Hourly: old report PDFs. */
  async reportsSweep(): Promise<number> {
    return this.eachOrg('report clean-up', (orgId) => this.reportPdfs(orgId));
  }

  /** Every few minutes: scheduled report emails that are due. */
  async reportMailSweep(): Promise<number> {
    return this.eachOrg('report email', (orgId) => this.reportMail(orgId));
  }

  private async eachOrg(what: string, fn: (orgId: string) => Promise<number>): Promise<number> {
    let n = 0;
    for (const orgId of await this.wdb.orgIds()) {
      try {
        n += await fn(orgId);
      } catch (e) {
        this.log.error(`The ${what} failed for organization ${orgId}: ${safeError(e)}`);
      }
    }
    return n;
  }

  async overstays(orgId: string): Promise<number> {
    return this.wdb.inOrg(orgId, async (tx) => {
      const { rows } = await tx.execute(sql`
        update visits v set overstay_alerted_at = now()
        from visitors vr, org_settings s
        where v.org_id = ${orgId} and vr.org_id = v.org_id and vr.id = v.visitor_id
          and s.org_id = v.org_id and s.overstay_alerts
          and v.status = 'on_site' and v.overstay_alerted_at is null
          -- The visit's newest pass, as the API reads it (visits.sql.ts), so the alert and the shown status agree.
          and (select p.valid_to from passes p where p.org_id = v.org_id and p.visit_id = v.id order by p.created_at desc limit 1) < now()
        returning v.id, vr.name`);
      for (const r of rows) {
        await this.alerts.raise(tx, orgId, {
          type: 'overstay', target: { type: 'visit', id: String(r.id) }, title: `${String(r.name)} overstayed`,
          body: 'The pass expired and the visitor is still on site.', once: true,
        });
      }
      return rows.length;
    });
  }

  async endOfDay(orgId: string): Promise<number> {
    const tz = this.env.APP_TIMEZONE;
    return this.wdb.inOrg(orgId, async (tx) => {
      // The first end-of-day time after the pass was issued, on the organization's clock.
      const { rows } = await tx.execute(sql`
        with due as (
          select e.id, ((date_trunc('day', e.created_at at time zone ${tz}) + s.end_of_day::interval) at time zone ${tz}) as deadline, e.created_at
          from equipment_passes e join org_settings s on s.org_id = e.org_id
          where e.org_id = ${orgId} and e.status = 'out_on_site' and e.end_of_day_flagged_at is null)
        update equipment_passes e set end_of_day_flagged_at = now()
        from due
        where e.org_id = ${orgId} and e.id = due.id
          and now() > case when due.deadline <= due.created_at then due.deadline + interval '1 day' else due.deadline end
        returning e.id, e.number, e.plate, e.driver_name`);
      for (const r of rows) {
        await this.alerts.raise(tx, orgId, {
          type: 'unreturned', target: { type: 'equipment', id: String(r.id) }, title: `${String(r.number)} still out after end of day`,
          body: `${String(r.plate)} · ${String(r.driver_name)}. Do the return check or follow up.`, audience: 'equipment.verify', once: true,
        });
      }
      return rows.length;
    });
  }

  /**
   * ID images older than the organization's retention. The file goes first: if deleting it fails,
   * nothing is marked and the next run tries again.
   */
  async idImageRetention(orgId: string): Promise<number> {
    const { rows } = await this.wdb.inOrg(orgId, (tx) =>
      tx.execute(sql`
        select u.key from uploads u join organizations o on o.id = u.org_id
        where u.org_id = ${orgId} and u.purpose = 'id_image' and u.purged_at is null
          and u.created_at < now() - make_interval(days => o.retention_days)
        order by u.created_at limit 500`),
    );
    for (const r of rows) {
      const key = String(r.key);
      await this.storage.remove(orgId, key);
      await this.wdb.inOrg(orgId, async (tx) => {
        await tx.execute(sql`update visitors set id_image_key = null where org_id = ${orgId} and id_image_key = ${key}`);
        await tx.execute(sql`update uploads set purged_at = now() where org_id = ${orgId} and key = ${key}`);
      });
    }
    return rows.length;
  }

  /**
   * Due report schedules: the closed period's report to each recipient who is still an active admin
   * with an email address, one outbox row each (the PDF rides in the row), then the next time. The
   * rows and the new time commit together, so a crash never sends twice or skips; a schedule whose
   * recipients have all gone moves on without sending.
   */
  async reportMail(orgId: string): Promise<number> {
    const tz = this.env.APP_TIMEZONE;
    return this.wdb.inOrg(orgId, async (tx) => {
      const { rows: due } = await tx.execute(sql`
        select range, to_jsonb(recipients) as recipients from report_schedules
        where org_id = ${orgId} and enabled and next_run_at <= now()
        for update skip locked`);
      let sent = 0;
      for (const d of due) {
        const range = String(d.range) as ReportRange;
        const ids = (d.recipients as string[]).join(',');
        const { rows: to } = await tx.execute(sql`
          select u.email from memberships m join users u on u.id = m.user_id
          where m.org_id = ${orgId} and m.active and m.role = 'admin' and u.email is not null and u.email <> ''
            and m.user_id = any (string_to_array(${ids}, ',')::uuid[])`);
        if (to.length) {
          const report = await buildReport(tx, orgId, range, tz, { closed: true });
          const org = await tx.execute(sql`select name from organizations where id = ${orgId}`);
          const orgName = String(org.rows[0]?.name ?? '');
          const pdf = Buffer.from(await reportPdf(report, orgName, tz)).toString('base64');
          const { text, ...mail } = reportEmail(report, orgName, tz, pdf);
          for (const r of to) {
            await tx.execute(sql`
              insert into outbox (org_id, kind, channel, recipient, body, data)
              values (${orgId}, 'message', 'email', ${String(r.email)}, ${text}, ${JSON.stringify({ report: mail })}::jsonb)`);
          }
          sent += to.length;
        }
        await tx.execute(sql`
          update report_schedules set next_run_at = ${nextRunSql(range, tz)},
                 last_sent_at = ${to.length ? sql`now()` : sql`last_sent_at`}
          where org_id = ${orgId} and range = ${range}`);
      }
      return sent;
    });
  }

  async reportPdfs(orgId: string, before = new Date(Date.now() - REPORT_PDF_HOURS * 3600_000)): Promise<number> {
    const old = await this.storage.listOlder(orgId, 'reports', before);
    for (const key of old) await this.storage.remove(orgId, key);
    return old.length;
  }
}
