import { Body, Controller, Delete, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { OrgScoped } from '../common/decorators';
import { err } from '../common/errors';
import { parse } from '../common/http';
import { DbService } from '../db/db.service';
import { AlertsService } from './alerts.service';

@Controller()
export class AlertsController {
  constructor(@Inject(AlertsService) private readonly alerts: AlertsService) {}

  @OrgScoped()
  @Get('alerts')
  list(@Query() query: Record<string, unknown>) {
    return this.alerts.list(query);
  }

  // Fixed paths before alerts/:alertId.
  @OrgScoped()
  @Get('alerts/count')
  count() {
    return this.alerts.count();
  }

  @OrgScoped()
  @Post('alerts/read-all')
  @HttpCode(200)
  readAll() {
    return this.alerts.readAll();
  }

  @OrgScoped()
  @Post('alerts/:alertId/read')
  @HttpCode(200)
  read(@Param('alertId') alertId: string) {
    return this.alerts.read(alertId);
  }
}

const registerDevice = z.object({
  token: z.string().trim().max(300).optional(),
  platform: z.string().max(20).optional(),
});

/** Push tokens of the signed-in account (no organization: one phone gets the pushes of every org). */
@Controller('devices')
export class DevicesController {
  constructor(@Inject(DbService) private readonly db: DbService) {}

  @Post()
  @HttpCode(204)
  async register(@Body() body: unknown): Promise<void> {
    const b = parse(registerDevice, body);
    if (!b.token || (b.platform !== 'ios' && b.platform !== 'android' && b.platform !== 'web')) throw err.validation('Send the push token and platform');
    const { tx } = this.db.ctx();
    // A token belongs to one member: the phone changed hands or someone else signed in on it.
    await tx.execute(sql`select account.register_device(${b.token}, ${b.platform})`);
  }

  @Delete(':token')
  @HttpCode(204)
  async remove(@Param('token') token: string): Promise<void> {
    const { tx, userId } = this.db.ctx();
    // Row-level security keeps this to the caller's own tokens.
    await tx.execute(sql`delete from account.devices where token = ${token} and user_id = ${userId}`);
  }
}
