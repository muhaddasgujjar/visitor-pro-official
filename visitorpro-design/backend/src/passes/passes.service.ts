/**
 * Pre-booking and passes (B3): invites, pass list, counts and detail, the gate list for offline
 * scanning, the organization's public QR keys, scan and manual code lookup, revoke and resend.
 *
 * Behaviour follows the mock server (mobile src/mocks/handlers.ts), which the app was built against:
 * same checks in the same order, same error codes.
 */
import { randomInt, randomUUID } from 'node:crypto';

import QRCode from 'qrcode';

import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { AlertsService } from '../alerts/alerts.service';
import { writeAudit } from '../common/audit';
import { sha256Hex } from '../common/crypto';
import { err } from '../common/errors';
import { firstName, pageWindow, parse, text, toPage, type Page } from '../common/http';
import { can, grantFor, roles } from '../common/permissions';
import { ENV, type Env } from '../config/env';
import { DbService, isUuid, type Tx } from '../db/db.service';
import { KeysService } from '../keys/keys.service';
import { findVisits, toVisit, type Visit } from '../visits/visits.sql';
import { VisitsService } from '../visits/visits.service';
import { Messenger, type Sent, type ShareMessage } from './messenger';
import { passCardGoneHtml, passCardHtml, passCardToken, passCardUrl, readPassCardToken } from './pass-card';
import { passEmail, type PassEmail } from './pass-email';
import { passMessage, type VisitorText } from './pass-message';
import {
  channels,
  filterWhere,
  findPasses,
  SENDABLE_VISITS,
  issuePass,
  newestFirst,
  passFilters,
  passQuery,
  resendChannelsOf,
  searchWhere,
  toDetail,
  toListItem,
  toPass,
  type Channel,
  type Pass,
  type PassDetail,
  type PassFilter,
  type PassListItem,
  type PassRow,
  type IssuePassInput,
} from './passes.sql';

/** Early arrivals (UC-06): a pass scans as valid this long before its window opens (mock EARLY_ARRIVAL_MS). */
const EARLY_ARRIVAL_MS = 2 * 3_600_000;
/** A slot picked just before it starts still counts. */
const PAST_SLACK_MS = 15 * 60_000;
/** Invites go at most a month ahead. */
const MAX_AHEAD_MS = 31 * 24 * 3_600_000;

const PHONE = /^(\+92|0)3\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CHANNEL_NAME: Record<Channel, string> = { whatsapp: 'WhatsApp', sms: 'SMS', email: 'email' };

/** Hosts are the roles that decide their visitors' requests (from the permission map, never by name). */
const HOST_ROLES = sql`(${sql.join(roles.filter((r) => can(r, 'request.decide')).map((r) => sql`${r}`), sql`, `)})`;

const optionalText = (max: number) => text(max).optional();

const createInvite = z.object({
  name: optionalText(120),
  phone: optionalText(40),
  email: optionalText(200),
  company: optionalText(120),
  purpose: optionalText(200),
  expectedAt: z.string().max(40).optional(),
  channel: z.string().max(20).optional(),
  hostId: z.string().max(60).optional(),
});

const listQuery = z.object({
  status: z.enum(passFilters, 'status must be all, active, used, expired or revoked').optional(),
  q: z.string().max(100).optional(),
});

const scanInput = z.object({ token: z.string().max(4000).optional(), siteId: z.string().max(60).nullable().optional() });
const lookupInput = z.object({ code: z.string().max(40).optional(), siteId: z.string().max(60).nullable().optional() });
const revokeInput = z.object({ reason: optionalText(500) });
const resendInput = z.object({ channel: z.string().max(20).optional() });

const isChannel = (v: unknown): v is Channel => (channels as readonly unknown[]).includes(v);

export type ScanResult = {
  result: 'valid' | 'expired' | 'not_yet_valid' | 'wrong_site' | 'blocked' | 'not_found' | 'used';
  pass: Pass | null;
  visit: Visit | null;
  action: 'check_in' | 'check_out' | null;
  blockedBy: 'revoked' | 'watchlist' | null;
};

@Injectable()
export class PassesService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(KeysService) private readonly keys: KeysService,
    @Inject(VisitsService) private readonly visits: VisitsService,
    @Inject(Messenger) private readonly messenger: Messenger,
    @Inject(AlertsService) private readonly alerts: AlertsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  // ----- pre-booking -----

  async invite(body: unknown): Promise<{ visit: Visit; pass: Pass; deliveredVia: Channel; share: ShareMessage | null }> {
    const { orgId, tx, userId, siteId: memberSite } = this.db.orgCtx();
    const b = parse(createInvite, body);
    const phone = (b.phone ?? '').replace(/\s/g, '');
    const email = b.email ?? '';
    if (!b.name || !b.purpose || !b.expectedAt) throw err.validation('Name, purpose and time are required');
    if (!PHONE.test(phone)) throw err.validation('Enter a mobile number like +92 300 1234567');
    if (!isChannel(b.channel)) throw err.validation('Channel must be whatsapp, sms or email');
    if (b.channel === 'email' && !email) throw err.validation('An email address is needed to send by email');
    if (email && !EMAIL.test(email)) throw err.validation('Enter a valid email address');
    const expected = Date.parse(b.expectedAt);
    if (!Number.isFinite(expected) || expected < Date.now() - PAST_SLACK_MS) throw err.validation('Pick a time that has not passed');
    if (expected > Date.now() + MAX_AHEAD_MS) throw err.validation('Pick a day within the next month');
    // The host: the one sent, or the caller when they can host (guards pick one).
    const hostId = b.hostId ?? userId;
    if (!(await this.isHost(tx, orgId, hostId))) throw err.validation('Pick who the visitor is meeting');

    const siteId = await this.visits.siteFor(tx, orgId, undefined, memberSite);
    const expectedAt = new Date(expected);
    const visitor = await tx.execute(sql`
      insert into visitors (org_id, name, phone, company) values (${orgId}, ${b.name}, ${b.phone ?? ''}, ${b.company ?? ''}) returning id`);
    const visitId = randomUUID();
    await tx.execute(sql`
      insert into visits (id, org_id, visitor_id, host_id, registered_by, site_id, purpose, status, expected_at, email)
      values (${visitId}, ${orgId}, ${String(visitor.rows[0]!.id)}, ${hostId}, ${userId}, ${siteId}, ${b.purpose}, 'expected', ${expectedAt}, ${email || null})`);
    const { pass, code } = await this.issueWithCode(tx, { orgId, visitId, siteId, validFrom: expectedAt, userId });
    const { text, email: card } = await this.inviteMessage(tx, orgId, await this.find(tx, orgId, pass.id), code);
    const { via: deliveredVia, share } = await this.deliver(tx, orgId, pass.id, b.channel, { phone: b.phone ?? '', email: email || null }, text, card);
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'pass.issue', type: 'passes', targetType: 'pass', targetId: pass.id,
      summary: `${firstName(await this.visits.userName(tx, userId))} issued pass ${pass.number} to ${b.name}`,
    });
    const [v] = await findVisits(tx, orgId, sql`x.id = ${visitId}`);
    return { visit: toVisit(v!), pass, deliveredVia, share };
  }

  // ----- reads -----

  async list(query: Record<string, unknown>): Promise<Page<PassListItem>> {
    const { orgId, tx } = this.db.orgCtx();
    const q = parse(listQuery, query);
    const { offset, limit } = pageWindow(query);
    const where = sql`${filterWhere(q.status ?? 'all')} and ${searchWhere((q.q ?? '').trim())}`;
    const rows = await findPasses(tx, orgId, where, sql`${newestFirst} limit ${limit + 1} offset ${offset}`);
    return toPage(rows.map(toListItem), offset, limit);
  }

  async counts(query: Record<string, unknown>): Promise<Record<PassFilter, number>> {
    const { orgId, tx } = this.db.orgCtx();
    const q = parse(listQuery.pick({ q: true }), query);
    const { rows } = await tx.execute(sql`
      select count(*)::int as all,
             count(*) filter (where y.status = 'active')::int as active,
             count(*) filter (where y.status = 'used')::int as used,
             count(*) filter (where y.status = 'expired')::int as expired,
             count(*) filter (where y.status = 'revoked')::int as revoked
      from (${passQuery(orgId, searchWhere((q.q ?? '').trim()))}) y`);
    const r = rows[0] ?? {};
    return { all: Number(r.all ?? 0), active: Number(r.active ?? 0), used: Number(r.used ?? 0), expired: Number(r.expired ?? 0), revoked: Number(r.revoked ?? 0) };
  }

  async detail(passId: string): Promise<PassDetail> {
    const { orgId, tx } = this.db.orgCtx();
    return toDetail(await this.find(tx, orgId, passId));
  }

  /**
   * What a gate phone needs to scan offline (PRD section 10): every pass that can still be used. A
   * revoked pass drops off at the next sync; tokens travel only as SHA-256 hashes, with no ID data.
   */
  async gateList() {
    const { orgId, tx } = this.db.orgCtx();
    const rows = await findPasses(tx, orgId, sql`x.visit_stored_status not in ('left', 'declined') and x.stored_status <> 'revoked'`, newestFirst);
    return {
      generatedAt: new Date().toISOString(),
      passes: rows.map((p) => ({
        id: p.id,
        visitId: p.visitId,
        number: p.number,
        tokenHash: p.tokenHash,
        siteId: p.siteId,
        validFrom: p.validFrom,
        validTo: p.validTo,
        status: p.status,
        visitStatus: p.visitStatus,
        visitorName: p.visitorName,
        company: p.company,
        hostName: p.hostName,
        blocked: p.blocked,
      })),
    };
  }

  /** The organization's Ed25519 public keys by kid, for verifying QR tokens offline. */
  async publicKeys() {
    const { orgId, tx } = this.db.orgCtx();
    const keys = await this.keys.publicKeys(tx, orgId);
    return {
      keys: keys.map((k) => ({ kid: k.kid, alg: 'EdDSA' as const, publicKey: k.publicKey, createdAt: k.createdAt.toISOString(), retiredAt: k.retiredAt?.toISOString() ?? null })),
    };
  }

  // ----- scanning -----

  async scan(body: unknown): Promise<ScanResult> {
    const { orgId, tx } = this.db.orgCtx();
    const b = parse(scanInput, body);
    const token = (b.token ?? '').trim();
    // The token is looked up by its hash, in this organization only: another organization's pass is not found.
    const [pass] = token ? await findPasses(tx, orgId, sql`x.token_hash = ${sha256Hex(token)}`) : [];
    return this.alertBlocked(tx, await this.outcome(tx, orgId, pass, b.siteId || null));
  }

  /** Manual entry at the gate: a pass number (VP-0471) or the invite's six-digit one-time code. */
  async lookupCode(body: unknown): Promise<ScanResult> {
    const { orgId, tx } = this.db.orgCtx();
    const b = parse(lookupInput, body);
    const code = (b.code ?? '').trim().toUpperCase();
    const siteId = b.siteId || null;
    const [byNumber] = code ? await findPasses(tx, orgId, sql`x.number = ${code}`) : [];
    if (byNumber) return this.alertBlocked(tx, await this.outcome(tx, orgId, byNumber, siteId));
    const [byCode] = /^\d{6}$/.test(code)
      ? await findPasses(tx, orgId, sql`x.id in (select id from passes where org_id = ${orgId} and one_time_code_hash = ${this.keys.passCodeHash(orgId, code)})`,
          sql`order by (x.stored_status = 'active') desc, x.created_at desc limit 1`)
      : [];
    if (!byCode) return this.outcome(tx, orgId, undefined, siteId);
    // One-time codes are single use: the check-in uses the pass, and from then on the pass number
    // is the way to look the visitor up (to check out, for example).
    const outcome = await this.alertBlocked(tx, await this.outcome(tx, orgId, byCode, siteId));
    if (byCode.storedStatus !== 'active' && outcome.result !== 'blocked') return { ...outcome, result: 'used', action: null };
    return outcome;
  }

  // ----- writes -----

  /** Admin, a guard at the gate, or the staff member who issued it; a reason is required and audited. */
  async revoke(passId: string, body: unknown): Promise<PassDetail> {
    const { orgId, tx, userId, role } = this.db.orgCtx();
    const p = await this.find(tx, orgId, passId, true);
    if (grantFor(role, 'pass.revoke') === 'own' && p.issuedById !== userId) throw err.forbidden('Staff can revoke only passes they issued');
    const reason = parse(revokeInput, body).reason ?? '';
    if (reason.length < 3) throw err.validation('Write why the pass is revoked');
    if (p.status !== 'active') throw err.conflict('Only an active pass can be revoked');
    await tx.execute(sql`
      update passes set status = 'revoked', revoked_reason = ${reason}, revoked_by = ${userId}, revoked_at = now()
      where org_id = ${orgId} and id = ${p.id}`);
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'pass.revoke', type: 'passes', targetType: 'pass', targetId: p.id,
      summary: `${firstName(await this.visits.userName(tx, userId))} revoked pass ${p.number} of ${p.visitorName}: ${reason}`,
    });
    return toDetail(await this.find(tx, orgId, p.id));
  }

  /**
   * Sends the invite again, by the same channel or another. Only the code's hash is stored, so the
   * message carries a new one-time code and the old one stops working.
   */
  async resend(passId: string, body: unknown): Promise<{ pass: PassDetail; deliveredVia: Channel; share: ShareMessage | null }> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const p = await this.find(tx, orgId, passId, true);
    const { channel } = parse(resendInput, body);
    if (!isChannel(channel)) throw err.validation('Channel must be whatsapp, sms or email');
    if (p.status !== 'active' || !SENDABLE_VISITS.includes(p.visitStoredStatus)) throw err.conflict('Only a pass that is still in use can be sent');
    if (!resendChannelsOf(p.visitStoredStatus, p.email).includes(channel)) throw err.validation('There is no email address for this visitor');
    const code = await this.freshCode(tx, orgId);
    await tx.execute(sql`update passes set one_time_code_hash = ${this.keys.passCodeHash(orgId, code)} where org_id = ${orgId} and id = ${p.id}`);
    const { text, email: card } = await this.inviteMessage(tx, orgId, p, code);
    const { via: deliveredVia, share } = await this.deliver(tx, orgId, p.id, channel, { phone: p.visitorPhone, email: p.email }, text, card);
    await writeAudit(tx, {
      orgId, actorId: userId, action: 'pass.resend', type: 'passes', targetType: 'pass', targetId: p.id,
      summary: `${firstName(await this.visits.userName(tx, userId))} resent pass ${p.number} to ${p.visitorName} by ${CHANNEL_NAME[deliveredVia]}`,
    });
    return { pass: toDetail(await this.find(tx, orgId, p.id)), deliveredVia, share };
  }

  // ----- helpers -----

  private async find(tx: Tx, orgId: string, passId: string, lock = false): Promise<PassRow> {
    if (!isUuid(passId)) throw err.notFound('Pass not found');
    // Revoke and resend lock the pass first, so two phones at once see each other's write.
    if (lock) await tx.execute(sql`select 1 from passes where org_id = ${orgId} and id = ${passId} for update`);
    const [p] = await findPasses(tx, orgId, sql`x.id = ${passId}`);
    if (!p) throw err.notFound('Pass not found');
    return p;
  }

  private async isHost(tx: Tx, orgId: string, userId: string): Promise<boolean> {
    if (!isUuid(userId)) return false;
    const { rows } = await tx.execute(
      sql`select 1 from memberships where org_id = ${orgId} and user_id = ${userId} and active and role in ${HOST_ROLES}`,
    );
    return rows.length > 0;
  }

  /** A six-digit code no other usable pass of the organization holds. */
  private async freshCode(tx: Tx, orgId: string): Promise<string> {
    for (let i = 0; i < 20; i++) {
      const code = String(randomInt(100000, 1000000));
      const { rows } = await tx.execute(sql`
        select 1 from passes where org_id = ${orgId} and one_time_code_hash = ${this.keys.passCodeHash(orgId, code)}
          and status = 'active' and valid_to >= now()`);
      if (!rows.length) return code;
    }
    // 20 collisions in a row among 900,000 codes means something is wrong: a 500, logged.
    throw new Error('Could not make a unique pass code');
  }

  /** An expected visit's pass with a fresh one-time code (invites, approved requests). Only the code's hash is stored. */
  async issueWithCode(tx: Tx, input: Omit<IssuePassInput, 'oneTimeCodeHash'>): Promise<{ pass: Pass; code: string }> {
    const code = await this.freshCode(tx, input.orgId);
    const pass = await issuePass(tx, this.keys, { ...input, oneTimeCodeHash: this.keys.passCodeHash(input.orgId, code) });
    return { pass, code };
  }

  /** Sends a message about a pass and records the channel actually used (WhatsApp falls back to SMS). */
  async deliver(
    tx: Tx,
    orgId: string,
    passId: string,
    channel: Channel,
    to: { phone: string; email: string | null },
    text: string | VisitorText,
    email: PassEmail | null = null,
  ): Promise<Sent> {
    const sent = await this.messenger.send(tx, orgId, channel, to, text, passId, email);
    await tx.execute(sql`update passes set delivered_via = ${sent.via} where org_id = ${orgId} and id = ${passId}`);
    return sent;
  }

  /** The invite: the WhatsApp and SMS forms (with the QR card link), and the HTML card with the QR code for email. */
  private async inviteMessage(tx: Tx, orgId: string, p: PassRow, code: string, lead?: string): Promise<{ text: VisitorText; email: PassEmail }> {
    const input = {
      orgName: await this.orgName(tx, orgId),
      visitorName: p.visitorName,
      number: p.number,
      code,
      validFrom: p.validFrom,
      validTo: p.validTo,
      siteName: p.siteName,
      hostName: p.hostName,
      purpose: p.purpose,
      timeZone: this.env.APP_TIMEZONE,
    };
    const link = this.env.PUBLIC_API_URL ? passCardUrl(this.env.PUBLIC_API_URL, passCardToken(this.env.JWT_SECRET, orgId, p.id)) : null;
    return { text: passMessage({ ...input, link, lead }), email: passEmail(input, p.qrToken) };
  }

  /** Sends a pass just issued with a code (an approved request) by WhatsApp, in the usual format. */
  async sendIssued(tx: Tx, orgId: string, passId: string, code: string, phone: string, lead: string): Promise<Sent> {
    const { text } = await this.inviteMessage(tx, orgId, await this.find(tx, orgId, passId), code, lead);
    return this.deliver(tx, orgId, passId, 'whatsapp', { phone, email: null }, text);
  }

  // ----- the public pass card (WhatsApp and SMS links) -----

  /** The card page, or null when the token is not ours; a used, revoked or expired pass gets the "no longer valid" page. */
  async passCard(token: string): Promise<string | null> {
    const found = await this.cardPass(token);
    if (!found) return null;
    const { orgId, p } = found;
    if (!p) return passCardGoneHtml();
    const base = this.env.PUBLIC_API_URL ?? '';
    return passCardHtml(
      { orgName: found.orgName, visitorName: p.visitorName, number: p.number, validFrom: p.validFrom, validTo: p.validTo, siteName: p.siteName, hostName: p.hostName, timeZone: this.env.APP_TIMEZONE },
      `${passCardUrl(base, passCardToken(this.env.JWT_SECRET, orgId, p.id))}/qr.png`,
    );
  }

  /** The QR PNG of a card, or null (unknown token, or the pass is no longer usable). */
  async passCardQr(token: string): Promise<Buffer | null> {
    const found = await this.cardPass(token);
    if (!found?.p) return null;
    return QRCode.toBuffer(found.p.qrToken, { type: 'png', width: 600, margin: 2, errorCorrectionLevel: 'M' });
  }

  private async cardPass(token: string): Promise<{ orgId: string; orgName: string; p: PassRow | null } | null> {
    const ids = readPassCardToken(this.env.JWT_SECRET, token);
    if (!ids) return null;
    return this.db.withScope({ orgId: ids.orgId }, async (tx) => {
      const [p] = await findPasses(tx, ids.orgId, sql`x.id = ${ids.passId}`);
      if (!p) return null;
      const usable = p.status === 'active' && SENDABLE_VISITS.includes(p.visitStoredStatus);
      return { orgId: ids.orgId, orgName: await this.orgName(tx, ids.orgId), p: usable ? p : null };
    });
  }

  /** A message to a visitor about no pass in particular (a declined request). */
  messageVisitor(tx: Tx, orgId: string, channel: Channel, to: { phone: string; email: string | null }, text: string | VisitorText): Promise<Sent> {
    return this.messenger.send(tx, orgId, channel, to, text);
  }

  async orgName(tx: Tx, orgId: string): Promise<string> {
    const { rows } = await tx.execute(sql`select name from organizations where id = ${orgId}`);
    return String(rows[0]?.name ?? 'VisitorPro');
  }

  /**
   * The scan rules (FR-12, UC-07, UC-09), in order: unknown, blocked (revoked or watchlist), visit over,
   * other site, visitor on site (valid, to check out), window ended, too early, valid (to check in).
   * A null site means the member works at every site of the organization.
   */
  private async outcome(tx: Tx, orgId: string, pass: PassRow | undefined, siteId: string | null): Promise<ScanResult> {
    const none = { action: null, blockedBy: null } as const;
    if (!pass) return { result: 'not_found', pass: null, visit: null, ...none };
    const [visitRow] = await findVisits(tx, orgId, sql`x.id = ${pass.visitId}`);
    const out = { pass: toPass(pass), visit: visitRow ? toVisit(visitRow) : null };
    if (pass.storedStatus === 'revoked') return { result: 'blocked', ...out, action: null, blockedBy: 'revoked' };
    if (pass.blocked) return { result: 'blocked', ...out, action: null, blockedBy: 'watchlist' };
    if (!visitRow || visitRow.status === 'left' || visitRow.status === 'declined') return { result: 'used', ...out, ...none };
    if (siteId && pass.siteId !== siteId) return { result: 'wrong_site', ...out, ...none };
    // A visitor on site (or overstaying) scans to leave, whatever the window.
    if (visitRow.status === 'on_site' || visitRow.status === 'overstay') return { result: 'valid', ...out, action: 'check_out', blockedBy: null };
    if (pass.status !== 'active') return { result: 'expired', ...out, ...none };
    if (Date.parse(pass.validFrom) - EARLY_ARRIVAL_MS > Date.now()) return { result: 'not_yet_valid', ...out, ...none };
    return { result: 'valid', ...out, action: 'check_in', blockedBy: null };
  }

  /** A watchlisted visitor at the gate raises one alert per visit (UC-05: alert a guard). */
  private async alertBlocked(tx: Tx, r: ScanResult): Promise<ScanResult> {
    const v = r.visit;
    if (r.blockedBy !== 'watchlist' || !v) return r;
    const { orgId, userId } = this.db.orgCtx();
    const scanner = firstName(await this.visits.userName(tx, userId));
    await this.alerts.raise(tx, orgId, {
      type: 'watchlist', target: { type: 'visit', id: v.id }, once: true,
      title: `Watchlist match at the gate: ${v.visitor.name}`, body: `${scanner} scanned the pass of a visitor on the watchlist.`,
    });
    return r;
  }
}
