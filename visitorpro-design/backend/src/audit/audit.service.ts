/**
 * The audit log (B6, PRD FR-22 and UC-14): newest first, filtered by type, and exported as CSV.
 *
 * Entries are append-only (the app role has no UPDATE or DELETE on audit_log). The list pages by a
 * cursor on (time, id), so entries written while someone scrolls do not shift the pages. Exporting
 * is itself an audit entry. CSV cells that a spreadsheet would run as a formula are quoted with a
 * leading apostrophe: summaries carry names that people type.
 */
import {
  Controller,
  Get,
  Inject,
  Injectable,
  Query,
  Res,
} from "@nestjs/common";
import { sql } from "drizzle-orm";
import type { Response } from "express";
import { z } from "zod";

import { writeAudit } from "../common/audit";
import { Requires } from "../common/decorators";
import { err } from "../common/errors";
import { clampLimit, firstName, parse, type Page } from "../common/http";
import { DbService } from "../db/db.service";

export type AuditEntry = {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  type: string;
  targetType: string;
  targetId: string;
  summary: string;
  at: string;
};

/** The most rows one export holds (newest first); longer history is a Phase 2 search. */
export const AUDIT_EXPORT_MAX = 50_000;

const query = z.object({
  type: z.string().max(20).optional(),
  cursor: z.string().max(200).optional(),
  limit: z.unknown().optional(),
});

type Cursor = { at: string; id: string };
const encodeCursor = (c: Cursor) =>
  Buffer.from(JSON.stringify([c.at, c.id]), "utf8").toString("base64url");
function decodeCursor(raw: string): Cursor {
  try {
    const [at, id] = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8"),
    ) as unknown[];
    if (
      typeof at === "string" &&
      typeof id === "string" &&
      !Number.isNaN(Date.parse(at)) &&
      /^[0-9a-f-]{36}$/i.test(id)
    )
      return { at, id };
  } catch {
    // falls through
  }
  throw err.validation("cursor is not valid");
}

/** A cell a spreadsheet would treat as a formula starts with = + - @ or a tab or carriage return. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

@Injectable()
export class AuditService {
  constructor(@Inject(DbService) private readonly db: DbService) {}

  async list(raw: Record<string, unknown>): Promise<Page<AuditEntry>> {
    const { orgId, tx } = this.db.orgCtx();
    const q = parse(query, raw);
    const limit = clampLimit(q.limit as number | undefined);
    const after = q.cursor ? decodeCursor(q.cursor) : null;
    const { rows } = await tx.execute(sql`
      select a.id, a.actor_id, coalesce(u.name, '') as actor_name, a.action, a.type, a.target_type, a.target_id, a.summary, a.at, a.at::text as at_text
      from audit_log a left join users u on u.id = a.actor_id
      where a.org_id = ${orgId}
        ${q.type ? sql`and a.type = ${q.type}` : sql``}
        ${after ? sql`and (a.at, a.id) < (${after.at}::timestamptz, ${after.id}::uuid)` : sql``}
      order by a.at desc, a.id desc
      limit ${limit + 1}`);
    const more = rows.length > limit;
    const page = more ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    return {
      items: page.map(toEntry),
      nextCursor:
        more && last
          ? encodeCursor({ at: String(last.at_text), id: String(last.id) })
          : null,
    };
  }

  async exportCsv(raw: Record<string, unknown>): Promise<string> {
    const { orgId, tx, userId } = this.db.orgCtx();
    const q = parse(query, raw);
    const { rows } = await tx.execute(sql`
      select a.id, a.actor_id, coalesce(u.name, '') as actor_name, a.action, a.type, a.target_type, a.target_id, a.summary, a.at
      from audit_log a left join users u on u.id = a.actor_id
      where a.org_id = ${orgId} ${q.type ? sql`and a.type = ${q.type}` : sql``}
      order by a.at desc, a.id desc
      limit ${AUDIT_EXPORT_MAX}`);
    const lines = rows
      .map(toEntry)
      .map((a) =>
        [
          a.at,
          a.actorName,
          a.action,
          a.type,
          a.targetType,
          a.targetId,
          a.summary,
        ]
          .map(csvCell)
          .join(","),
      );
    const actor = await tx.execute(
      sql`select name from users where id = ${userId}`,
    );
    // Written after the read, so the export does not list itself.
    await writeAudit(tx, {
      orgId,
      actorId: userId,
      action: "audit.export",
      type: "admin",
      targetType: "audit",
      targetId: q.type ?? "all",
      summary: `${firstName(String(actor.rows[0]?.name ?? ""))} exported the audit log${q.type ? ` (${q.type})` : ""}: ${rows.length} entries`,
    });
    return [
      "at,actor,action,type,target_type,target_id,summary",
      ...lines,
    ].join("\n");
  }
}

function toEntry(r: Record<string, unknown>): AuditEntry {
  return {
    id: String(r.id),
    actorId: String(r.actor_id),
    actorName: String(r.actor_name),
    action: String(r.action),
    type: String(r.type),
    targetType: String(r.target_type),
    targetId: String(r.target_id),
    summary: String(r.summary),
    at: new Date(String(r.at)).toISOString(),
  };
}

@Controller("audit")
export class AuditController {
  constructor(@Inject(AuditService) private readonly audit: AuditService) {}

  @Requires("audit.read")
  @Get()
  list(@Query() q: Record<string, unknown>) {
    return this.audit.list(q);
  }

  @Requires("audit.read")
  @Get("export")
  async export(
    @Query() q: Record<string, unknown>,
    @Res({ passthrough: true }) res: Response,
  ) {
    const csv = await this.audit.exportCsv(q);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    return csv;
  }
}
