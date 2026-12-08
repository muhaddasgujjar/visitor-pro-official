import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';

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

  /** The visits table as CSV for the web console (W2): admins, like reports. Audited. */
  @Requires('reports.view')
  @Get('visits/export')
  async export(@Query() query: Record<string, unknown>, @Res({ passthrough: true }) res: Response) {
    const csv = await this.visits.exportCsv(query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="visits-${new Date().toISOString().slice(0, 10)}.csv"`);
    return csv;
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
