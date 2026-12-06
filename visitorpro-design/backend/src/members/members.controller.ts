import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Inject } from '@nestjs/common';

import { Requires } from '../common/decorators';
import { MembersService } from './members.service';

@Controller()
export class MembersController {
  constructor(@Inject(MembersService) private readonly members: MembersService) {}

  @Requires('members.manage')
  @Get('members')
  list(@Query() query: Record<string, unknown>) {
    return this.members.list(query);
  }

  @Requires('members.manage')
  @Get('members/lookup')
  lookup(@Query() query: Record<string, unknown>) {
    return this.members.lookup(query);
  }

  @Requires('members.manage')
  @Post('members')
  @HttpCode(201)
  add(@Body() body: unknown) {
    return this.members.add(body);
  }

  @Requires('members.manage')
  @Patch('members/:userId')
  @HttpCode(200)
  update(@Param('userId') userId: string, @Body() body: unknown) {
    return this.members.update(userId, body);
  }

  @Requires('members.manage')
  @Delete('members/:userId')
  @HttpCode(204)
  async remove(@Param('userId') userId: string) {
    await this.members.remove(userId);
  }

  @Requires('members.manage')
  @Get('join-requests')
  joinRequests(@Query() query: Record<string, unknown>) {
    return this.members.joinRequests(query);
  }

  @Requires('members.manage')
  @Post('join-requests/:requestId/decision')
  @HttpCode(200)
  decide(@Param('requestId') requestId: string, @Body() body: unknown) {
    return this.members.decide(requestId, body);
  }
}
