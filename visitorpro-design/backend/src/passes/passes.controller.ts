import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';

import { CODE_LOOKUP_LIMIT, OrgScoped, Public, RateLimit, Requires, type RateLimitSpec } from '../common/decorators';
import { PassesService } from './passes.service';

/** The pass card page and its QR, opened by visitors from WhatsApp and SMS links: per IP, generous for link previews. */
const PASS_CARD_LIMIT: RateLimitSpec = { name: 'pass-card', limit: 120, windowSeconds: 600 };

@Controller()
export class PassesController {
  constructor(@Inject(PassesService) private readonly passes: PassesService) {}

  @Public()
  @RateLimit(PASS_CARD_LIMIT)
  @Get('p/:cardToken')
  async card(@Param('cardToken') token: string, @Res() res: Response) {
    const html = await this.passes.passCard(token);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.status(html ? 200 : 404).type('html').send(html ?? 'Not found');
  }

  @Public()
  @RateLimit(PASS_CARD_LIMIT)
  @Get('p/:cardToken/qr.png')
  async cardQr(@Param('cardToken') token: string, @Res() res: Response) {
    const png = await this.passes.passCardQr(token);
    res.setHeader('Cache-Control', 'no-store');
    if (!png) {
      res.status(404).type('text').send('Not found');
      return;
    }
    res.status(200).type('png').send(png);
  }

  @Requires('visitor.register')
  @Post('invites')
  @HttpCode(201)
  invite(@Body() body: unknown) {
    return this.passes.invite(body);
  }

  @OrgScoped()
  @Get('passes')
  list(@Query() query: Record<string, unknown>) {
    return this.passes.list(query);
  }

  // Fixed paths before passes/:passId.
  @OrgScoped()
  @Get('passes/counts')
  counts(@Query() query: Record<string, unknown>) {
    return this.passes.counts(query);
  }

  @Requires('visit.checkInOut')
  @Get('passes/gate-list')
  gateList() {
    return this.passes.gateList();
  }

  @OrgScoped()
  @Get('passes/keys')
  keys() {
    return this.passes.publicKeys();
  }

  @Requires('visit.checkInOut')
  @Post('passes/scan')
  @HttpCode(200)
  scan(@Body() body: unknown) {
    return this.passes.scan(body);
  }

  @Requires('visit.checkInOut')
  @Post('passes/lookup-code')
  @RateLimit(CODE_LOOKUP_LIMIT)
  @HttpCode(200)
  lookupCode(@Body() body: unknown) {
    return this.passes.lookupCode(body);
  }

  @OrgScoped()
  @Get('passes/:passId')
  detail(@Param('passId') passId: string) {
    return this.passes.detail(passId);
  }

  @Requires('pass.revoke')
  @Post('passes/:passId/revoke')
  @HttpCode(200)
  revoke(@Param('passId') passId: string, @Body() body: unknown) {
    return this.passes.revoke(passId, body);
  }

  @Requires('visitor.register')
  @Post('passes/:passId/resend')
  @HttpCode(200)
  resend(@Param('passId') passId: string, @Body() body: unknown) {
    return this.passes.resend(passId, body);
  }
}
