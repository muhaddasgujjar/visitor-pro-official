import { Body, Controller, Get, HttpCode, Injectable, Patch, Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { writeAudit } from '../common/audit';
import { err } from '../common/errors';
import { parse } from '../common/http';
import { OrgScoped, Requires } from '../common/decorators';
import { DbService, type Tx } from '../db/db.service';
import { orgSettings, organizations } from '../db/schema';
import { OrgsService, photoPolicies } from '../orgs/orgs.service';

export type Settings = {
  requireIdScan: boolean;
  requirePhoto: boolean;
  hostApproval: boolean;
  consent: boolean;
  overstayAlerts: boolean;
  watchlistScreening: boolean;
  retentionDays: number;
  photoPolicy: string;
  capacity: number | null;
  endOfDay: string;
};

const SWITCHES = {
  requireIdScan: 'Require ID scan',
  requirePhoto: 'Require visitor photo',
  hostApproval: 'Host approval',
  consent: 'Privacy consent and NDA',
  overstayAlerts: 'Overstay alerts',
  watchlistScreening: 'Watchlist screening',
} as const;
type Switch = keyof typeof SWITCHES;

const updateSettings = z.object({
  requireIdScan: z.boolean().optional(),
  requirePhoto: z.boolean().optional(),
  hostApproval: z.boolean().optional(),
  consent: z.boolean().optional(),
  overstayAlerts: z.boolean().optional(),
  watchlistScreening: z.boolean().optional(),
  retentionDays: z.union([z.literal(30), z.literal(90), z.literal(180), z.literal(365)], 'Retention must be 30, 90, 180 or 365 days').optional(),
  photoPolicy: z.enum(photoPolicies, 'Photo policy must be off, optional or required').optional(),
  capacity: z.number().int().min(1).max(100_000).nullable().optional(),
  endOfDay: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'End of day must be a time like 20:00').optional(),
});

@Injectable()
export class SettingsService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(OrgsService) private readonly orgs: OrgsService,
  ) {}

  async read(tx: Tx, orgId: string): Promise<Settings> {
    const [row] = await tx
      .select({ s: orgSettings, retentionDays: organizations.retentionDays, photoPolicy: organizations.photoPolicy, capacity: organizations.capacity })
      .from(orgSettings)
      .innerJoin(organizations, eq(organizations.id, orgSettings.orgId))
      .where(eq(orgSettings.orgId, orgId));
    if (!row) throw err.notFound('Settings not found');
    const { s } = row;
    return {
      requireIdScan: s.requireIdScan,
      requirePhoto: s.requirePhoto,
      hostApproval: s.hostApproval,
      consent: s.consent,
      overstayAlerts: s.overstayAlerts,
      watchlistScreening: s.watchlistScreening,
      retentionDays: row.retentionDays,
      photoPolicy: row.photoPolicy,
      capacity: row.capacity,
      endOfDay: s.endOfDay,
    };
  }

  async get(): Promise<Settings> {
    const { tx, orgId } = this.db.orgCtx();
    return this.read(tx, orgId);
  }

  /** Each change writes its own audit entry (PRD section 11, Milestone 7). */
  async update(body: unknown): Promise<Settings> {
    const input = parse(updateSettings, body);
    const { tx, orgId, userId } = this.db.orgCtx();
    const current = await this.read(tx, orgId);
    const actor = await this.orgs.actorName(tx, userId);
    const audit = (action: string, summary: string) =>
      writeAudit(tx, { orgId, actorId: userId, action, type: 'admin', targetType: 'org', targetId: orgId, summary: `${actor} ${summary}` });

    const flags: Partial<Record<Switch, boolean>> = {};
    for (const k of Object.keys(SWITCHES) as Switch[]) {
      const v = input[k];
      if (v === undefined || v === current[k]) continue;
      flags[k] = v;
      await audit('settings.policy', `turned ${v ? 'on' : 'off'} ${SWITCHES[k]}`);
    }
    const endOfDay = input.endOfDay !== undefined && input.endOfDay !== current.endOfDay ? input.endOfDay : undefined;
    if (endOfDay) await audit('settings.end_of_day', `set the end of day to ${endOfDay}`);
    if (Object.keys(flags).length || endOfDay) {
      await tx.update(orgSettings).set({ ...flags, ...(endOfDay ? { endOfDay } : {}), updatedAt: new Date() }).where(eq(orgSettings.orgId, orgId));
    }

    const org: Partial<typeof organizations.$inferInsert> = {};
    if (input.retentionDays !== undefined) {
      org.retentionDays = input.retentionDays;
      await audit('settings.retention', `set ID image retention to ${input.retentionDays} days`);
    }
    if (input.photoPolicy !== undefined && input.photoPolicy !== current.photoPolicy) {
      org.photoPolicy = input.photoPolicy;
      await audit('settings.photo_policy', `set the photo policy to ${input.photoPolicy}`);
    }
    if (input.capacity !== undefined) org.capacity = input.capacity;
    if (Object.keys(org).length) await tx.update(organizations).set(org).where(eq(organizations.id, orgId));
    return this.read(tx, orgId);
  }
}

@Controller('settings')
export class SettingsController {
  constructor(@Inject(SettingsService) private readonly settings: SettingsService) {}

  @OrgScoped()
  @Get()
  get() {
    return this.settings.get();
  }

  @Requires('org.manage')
  @Patch()
  @HttpCode(200)
  update(@Body() body: unknown) {
    return this.settings.update(body);
  }
}
