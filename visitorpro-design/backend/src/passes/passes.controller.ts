import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';

import { CODE_LOOKUP_LIMIT, OrgScoped, RateLimit, Requires } from '../common/decorators';
import { PassesService } from './passes.service';

@Controller()
export class PassesController {
  constructor(@Inject(PassesService) private readonly passes: PassesService) {}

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
