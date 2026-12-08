/**
 * The live WebSocket (contract section 13): one connection per phone and organization at /v1/ws.
 *
 * Sign-in at connect: the Authorization (Bearer access token) and X-Org-Id headers on the upgrade
 * request, as the phone app sends them. A client that cannot set headers (a browser) sends
 * {"type":"auth","token":"…","orgId":"…"} as its first message within 10 seconds instead. Tokens
 * never go in the URL, so they never reach access logs.
 *
 * The same checks as an API request: the token, a live session, an active membership. They run
 * again every minute, and the socket closes when the access token expires, so a revoked session,
 * a disabled member or a removed one stops getting events (the app reconnects with a fresh token).
 *
 * Events come from the worker through Redis (EVENTS_CHANNEL); each goes to the sockets of its
 * organization whose role allows the event's audience. Server to client only: {"type","data"}.
 *
 * Close codes: 4400 bad first message, 4401 sign in again, 4403 not a member (or turned off),
 * 4408 no sign-in in time.
 */
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';

import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type Redis from 'ioredis';
import { WebSocket, WebSocketServer } from 'ws';

import { TokensService, type AccessClaims } from '../auth/tokens.service';
import { AppError } from '../common/errors';
import { actions, can, isRole, type Action, type Role } from '../common/permissions';
import { RedisService } from '../common/redis.service';
import { DbService, isUuid } from '../db/db.service';
import { memberships } from '../db/schema';
import { EVENTS_CHANNEL, type LiveEvent } from '../delivery/events';
import { safeError } from '../delivery/safe-error';

export const WS_PATH = '/v1/ws';
const AUTH_TIMEOUT_MS = 10_000;
const RECHECK_MS = 60_000;
const PING_MS = 30_000;

type Client = {
  ws: WebSocket;
  userId: string;
  sessionId: string;
  orgId: string;
  role: Role;
  alive: boolean;
  timers: NodeJS.Timeout[];
};

const isAction = (v: unknown): v is Action => typeof v === 'string' && (actions as readonly string[]).includes(v);

class Refused extends Error {
  constructor(readonly code: number, message: string) {
    super(message);
  }
}

@Injectable()
export class LiveGateway implements OnModuleDestroy {
  private readonly log = new Logger('LiveGateway');
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
  private readonly clients = new Set<Client>();
  private subscriber: Redis | null = null;
  private pinger: NodeJS.Timeout | null = null;

  constructor(
    @Inject(TokensService) private readonly tokens: TokensService,
    @Inject(DbService) private readonly db: DbService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  /** Listens for upgrades on the API's HTTP server and for events on Redis. */
  async attach(server: Server) {
    server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      const path = (req.url ?? '').split('?')[0];
      if (path !== WS_PATH) {
        socket.destroy();
        return;
      }
      this.wss.handleUpgrade(req, socket, head, (ws) => void this.connected(ws, req));
    });
    this.subscriber = this.redis.client.duplicate();
    this.subscriber.on('message', (_channel: string, message: string) => this.dispatch(message));
    await this.subscriber.subscribe(EVENTS_CHANNEL);
    this.pinger = setInterval(() => this.ping(), PING_MS);
  }

  /** How many signed-in sockets this process holds (tests, health). */
  get size() {
    return this.clients.size;
  }

  async onModuleDestroy() {
    if (this.pinger) clearInterval(this.pinger);
    for (const c of this.clients) this.drop(c, 1001, 'Server shutting down');
    this.wss.close();
    this.subscriber?.disconnect();
  }

  private async connected(ws: WebSocket, req: IncomingMessage) {
    const auth = req.headers.authorization;
    const org = req.headers['x-org-id'];
    if (auth) {
      await this.signIn(ws, auth, typeof org === 'string' ? org : '');
      return;
    }
    // No headers: the first message signs in.
    const timer = setTimeout(() => ws.close(4408, 'Sign in first'), AUTH_TIMEOUT_MS);
    ws.once('message', (raw) => {
      clearTimeout(timer);
      let msg: { type?: unknown; token?: unknown; orgId?: unknown };
      try {
        msg = JSON.parse(String(raw)) as typeof msg;
      } catch {
        msg = {};
      }
      if (msg.type !== 'auth' || typeof msg.token !== 'string' || typeof msg.orgId !== 'string') {
        ws.close(4400, 'The first message must be {"type":"auth","token","orgId"}');
        return;
      }
      void this.signIn(ws, `Bearer ${msg.token}`, msg.orgId);
    });
    ws.on('close', () => clearTimeout(timer));
  }

  private async signIn(ws: WebSocket, authorization: string, orgId: string) {
    let claims: AccessClaims;
    let role: Role;
    let count: number;
    try {
      claims = await this.tokens.verifyAccess(authorization).catch(() => {
        throw new Refused(4401, 'Sign in again');
      });
      ({ role, count } = await this.check(claims, orgId, true));
    } catch (e) {
      const r = e instanceof Refused ? e : new Refused(1011, 'Try again');
      if (!(e instanceof Refused)) this.log.error(`WebSocket sign-in failed: ${safeError(e)}`);
      ws.close(r.code, r.message);
      return;
    }
    if (ws.readyState !== WebSocket.OPEN) return;
    const client: Client = { ws, userId: claims.userId, sessionId: claims.sessionId, orgId, role, alive: true, timers: [] };
    this.clients.add(client);
    ws.on('pong', () => (client.alive = true));
    ws.on('close', () => this.forget(client));
    ws.on('error', () => this.forget(client));
    // Nothing is read from the client after sign-in.
    ws.on('message', () => undefined);
    if (claims.exp) client.timers.push(setTimeout(() => this.drop(client, 4401, 'The access token expired'), Math.max(0, claims.exp * 1000 - Date.now())));
    const recheck = setInterval(() => void this.recheck(client), RECHECK_MS);
    client.timers.push(recheck);
    this.send(client, 'ready', { orgId, role });
    this.send(client, 'onsite.count', { count });
  }

  /** The session is live and the membership active; returns the role (and the on-site count at sign-in). */
  private async check(claims: AccessClaims, orgId: string, withCount: boolean): Promise<{ role: Role; count: number }> {
    if (!isUuid(orgId)) throw new Refused(4403, 'You are not a member of this organization');
    return this.db.withScope({ userId: claims.userId, orgId }, async (tx) => {
      const { rows } = await tx.execute<{ state: string | null }>(sql`select account.session_state(${claims.sessionId}::uuid) as state`);
      if (rows[0]?.state) throw new Refused(4401, 'Your session has ended; sign in again');
      const [m] = await tx
        .select({ role: memberships.role, active: memberships.active })
        .from(memberships)
        .where(and(eq(memberships.orgId, orgId), eq(memberships.userId, claims.userId)));
      if (!m || !isRole(m.role)) throw new Refused(4403, 'You are not a member of this organization');
      if (!m.active) throw new Refused(4403, 'Your access to this organization was turned off by an admin');
      if (!withCount) return { role: m.role, count: 0 };
      const c = await tx.execute(sql`select count(*)::int as n from visits where org_id = ${orgId} and status = 'on_site'`);
      return { role: m.role, count: Number(c.rows[0]?.n ?? 0) };
    }).catch((e: unknown) => {
      // withScope refuses a malformed id the same way as a stranger.
      if (e instanceof AppError) throw new Refused(e.status === 401 ? 4401 : 4403, e.message);
      throw e;
    });
  }

  /** Runs the per-minute check for every socket now (tests). */
  async recheckAll() {
    await Promise.all([...this.clients].map((c) => this.recheck(c)));
  }

  private async recheck(client: Client) {
    try {
      const { role } = await this.check({ userId: client.userId, sessionId: client.sessionId }, client.orgId, false);
      client.role = role;
    } catch (e) {
      if (e instanceof Refused) this.drop(client, e.code, e.message);
      // A database hiccup: keep the socket and check again next time.
    }
  }

  private dispatch(message: string) {
    let event: LiveEvent;
    try {
      event = JSON.parse(message) as LiveEvent;
    } catch {
      return;
    }
    const audience = isAction(event.audience) ? event.audience : null;
    for (const c of this.clients) {
      if (c.orgId !== event.orgId) continue;
      if (audience && !can(c.role, audience)) continue;
      this.send(c, event.type, event.data);
    }
  }

  private send(c: Client, type: string, data: Record<string, unknown>) {
    if (c.ws.readyState === WebSocket.OPEN) c.ws.send(JSON.stringify({ type, data }));
  }

  private ping() {
    for (const c of this.clients) {
      if (!c.alive) {
        c.ws.terminate();
        this.forget(c);
        continue;
      }
      c.alive = false;
      c.ws.ping();
    }
  }

  private drop(c: Client, code: number, reason: string) {
    this.forget(c);
    c.ws.close(code, reason);
  }

  private forget(c: Client) {
    for (const t of c.timers) clearTimeout(t);
    c.timers = [];
    this.clients.delete(c);
  }
}
