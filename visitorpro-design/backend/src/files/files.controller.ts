/**
 * Uploads and file views (B2). The phone asks for a signed PUT URL, uploads the photo straight to the
 * private bucket, then sends only the key with the visit. Viewing a file gives a signed GET URL; an ID
 * image needs id.view (staff: their own visitors only) and every view is audited.
 */
import { randomUUID } from 'node:crypto';

import { Body, Controller, Get, HttpCode, Inject, Injectable, Param, Post } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { z } from 'zod';

import { writeAudit } from '../common/audit';
import { OrgScoped } from '../common/decorators';
import { err } from '../common/errors';
import { firstName, parse } from '../common/http';
import { can, grantFor } from '../common/permissions';
import { DbService } from '../db/db.service';
import { SIGNED_URL_SECONDS, StorageService } from './storage.service';

export const uploadPurposes = ['id_image', 'visitor_photo', 'equipment_entry', 'equipment_return', 'avatar'] as const;
const signUpload = z.object({
  purpose: z.enum(uploadPurposes, 'Unknown upload purpose'),
  contentType: z.enum(['image/jpeg', 'image/png'], 'contentType must be image/jpeg or image/png'),
});
/** Keys are made here: <folder>/<uuid>.<ext>. Anything else is not a file of ours. */
const KEY = /^(id|visitor_photo|equipment_entry|equipment_return|avatar)\/[0-9a-f-]{36}\.(jpg|png)$/;

@Injectable()
export class FilesService {
  constructor(
    @Inject(DbService) private readonly db: DbService,
    @Inject(StorageService) private readonly storage: StorageService,
  ) {}

  async sign(body: unknown) {
    const { orgId, tx, userId } = this.db.orgCtx();
    const b = parse(signUpload, body);
    const folder = b.purpose === 'id_image' ? 'id' : b.purpose;
    const key = `${folder}/${randomUUID()}.${b.contentType === 'image/png' ? 'png' : 'jpg'}`;
    await tx.execute(sql`insert into uploads (key, org_id, purpose, content_type, created_by) values (${key}, ${orgId}, ${b.purpose}, ${b.contentType}, ${userId})`);
    return { key, uploadUrl: await this.storage.signPut(orgId, key, b.contentType), expiresIn: SIGNED_URL_SECONDS };
  }

  async view(key: string) {
    const { orgId, tx, userId, role } = this.db.orgCtx();
    if (!KEY.test(key)) throw err.notFound('File not found');
    // Row-level security: another organization's key is simply not found.
    // A purged file (ID retention or a visitor erasure) is gone: no URL to a deleted object.
    const { rows } = await tx.execute(sql`select purpose from uploads where org_id = ${orgId} and key = ${key} and purged_at is null`);
    if (!rows[0]) throw err.notFound('File not found');
    if (rows[0].purpose === 'id_image') {
      if (!can(role, 'id.view')) throw err.forbidden('Your role cannot view ID images');
      const visit = await tx.execute(sql`
        select v.id, v.host_id, v.registered_by, vr.name from visitors vr join visits v on v.org_id = vr.org_id and v.visitor_id = vr.id
        where vr.org_id = ${orgId} and vr.id_image_key = ${key} limit 1`);
      const v = visit.rows[0];
      if (grantFor(role, 'id.view') === 'own' && (!v || (v.host_id !== userId && v.registered_by !== userId))) {
        throw err.forbidden('You can only see IDs of your own visitors');
      }
      const actor = await tx.execute(sql`select name from users where id = ${userId}`);
      const who = firstName(String(actor.rows[0]?.name ?? ''));
      // Every view of an ID image is logged (PRD sections 2 and 9), on the visit when there is one.
      await writeAudit(tx, {
        orgId,
        actorId: userId,
        action: 'id.view',
        type: 'id_access',
        targetType: v ? 'visit' : 'file',
        targetId: v ? String(v.id) : key,
        summary: v ? `${who} viewed the ID image of ${String(v.name)}` : `${who} viewed an ID image`,
      });
    }
    return { url: await this.storage.signGet(orgId, key), expiresIn: SIGNED_URL_SECONDS };
  }
}

@Controller()
export class FilesController {
  constructor(@Inject(FilesService) private readonly files: FilesService) {}

  @OrgScoped()
  @Post('uploads/sign')
  @HttpCode(201)
  sign(@Body() body: unknown) {
    return this.files.sign(body);
  }

  @OrgScoped()
  @Get('files/:key')
  view(@Param('key') key: string) {
    return this.files.view(key);
  }
}
