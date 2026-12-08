import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';

import { ID_REVEAL_LIMIT, OrgScoped, RateLimit, Requires } from '../common/decorators';
import { VisitsService } from './visits.service';

@Controller()
export class VisitsController {
  constructor(@Inject(VisitsService) private readonly visits: VisitsService) {}

  @OrgScoped()
  @Get('visits')
  list(@Query() query: Record<string, unknown>) {
    return this.visits.list(query);
  }

  // Fixed paths before visits/:visitId.
  @OrgScoped()
  @Get('visits/counts')
  counts(@Query() query: Record<string, unknown>) {
    return this.visits.counts(query);
  }

  @OrgScoped()
  @Get('visits/summary')
  summary() {
    return this.visits.summary();
  }

  @Requires('visitor.register')
  @Post('visits/check')
  @HttpCode(200)
  check(@Body() body: unknown) {
    return this.visits.check(body);
  }

  @Requires('visitor.register')
  @Post('visits')
  @HttpCode(201)
  create(@Body() body: unknown) {
    return this.visits.create(body);
  }

  @OrgScoped()
  @Get('visits/:visitId')
  detail(@Param('visitId') visitId: string) {
    return this.visits.detail(visitId);
  }

  @Requires('id.view')
  @Post('visits/:visitId/reveal-id')
  @RateLimit(ID_REVEAL_LIMIT)
  @HttpCode(200)
  reveal(@Param('visitId') visitId: string) {
    return this.visits.revealId(visitId);
  }

  @Requires('visit.checkInOut')
  @Post('visits/:visitId/check-in')
  @HttpCode(200)
  checkIn(@Param('visitId') visitId: string, @Body() body: unknown) {
    return this.visits.checkIn(visitId, body);
  }

  @Requires('visit.checkInOut')
  @Post('visits/:visitId/check-out')
  @HttpCode(200)
  checkOut(@Param('visitId') visitId: string, @Body() body: unknown) {
    return this.visits.checkOut(visitId, body);
  }

  @OrgScoped()
  @Get('hosts')
  hosts() {
    return this.visits.hosts();
  }
}
