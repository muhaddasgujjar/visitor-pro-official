import { Body, Controller, Get, HttpCode, Param, Patch, Post, Inject } from '@nestjs/common';

import { Requires } from '../common/decorators';
import { OrgsService } from './orgs.service';

@Controller('orgs')
export class OrgsController {
  constructor(@Inject(OrgsService) private readonly orgs: OrgsService) {}

  @Post()
  @HttpCode(201)
  create(@Body() body: unknown) {
    return this.orgs.create(body);
  }

  @Get('mine')
  mine() {
    return this.orgs.mine();
  }

  @Get('join')
  myJoinRequests() {
    return this.orgs.myJoinRequests();
  }

  @Post('join')
  @HttpCode(201)
  join(@Body() body: unknown) {
    return this.orgs.join(body);
  }

  @Requires('org.manage')
  @Patch(':orgId')
  @HttpCode(200)
  update(@Param('orgId') orgId: string, @Body() body: unknown) {
    return this.orgs.update(orgId, body);
  }

  @Requires('org.manage')
  @Post(':orgId/code')
  @HttpCode(200)
  newCode(@Param('orgId') orgId: string) {
    return this.orgs.newCode(orgId);
  }
}
