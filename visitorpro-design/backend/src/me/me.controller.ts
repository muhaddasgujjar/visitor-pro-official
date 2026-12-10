import { Body, Controller, Get, HttpCode, Patch, Post, Inject } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { AuthService } from '../auth/auth.service';
import { err } from '../common/errors';
import { parse, text } from '../common/http';
import { DbService } from '../db/db.service';
import { users } from '../db/schema';
import { toUser, userColumns, type User } from './users';

const updateMe = z.object({
  name: text(120).pipe(z.string().min(2, 'Enter your full name')).optional(),
  phone: text(40).nullable().optional(),
  title: text(80).nullable().optional(),
  avatarPreset: z.number().int().min(0).max(20).nullable().optional(),
});

@Controller('me')
export class MeController {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  /** Connects a Google account, so the user can sign in with Google from then on. */
  @Post('google')
  @HttpCode(204)
  async connectGoogle(@Body() body: unknown): Promise<void> {
    await this.auth.connectGoogle(body);
  }

  @Get()
  async get(): Promise<User> {
    const { tx, userId } = this.db.ctx();
    const [row] = await tx.select(userColumns).from(users).where(eq(users.id, userId));
    if (!row) throw err.unauthorized();
    return toUser(row);
  }

  @Patch()
  @HttpCode(200)
  async update(@Body() body: unknown): Promise<User> {
    const input = parse(updateMe, body);
    const { tx, userId } = this.db.ctx();
    const set: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (input.name !== undefined) set.name = input.name;
    if (input.phone !== undefined) set.phone = input.phone || null;
    if (input.title !== undefined) set.title = input.title || null;
    if (input.avatarPreset !== undefined) set.avatarPreset = input.avatarPreset;
    // Row-level security limits the update to the caller's own row.
    const [row] = await tx.update(users).set(set).where(eq(users.id, userId)).returning(userColumns);
    if (!row) throw err.unauthorized();
    return toUser(row);
  }
}
