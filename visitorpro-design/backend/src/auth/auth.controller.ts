import { Body, Controller, Get, HttpCode, Inject, Post, Query, Res } from '@nestjs/common';
import type { Request, Response } from 'express';

import { Public, RateLimit } from '../common/decorators';
import { ENV, type Env } from '../config/env';
import { AuthService } from './auth.service';
import { resetLandingHtml } from './reset-email';

const usernameOf = (req: Request) => String((req.body as { username?: unknown } | undefined)?.username ?? '').toLowerCase();

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Public()
  @RateLimit({ name: 'signup', limit: 10, windowSeconds: 3600 })
  @Post('signup')
  @HttpCode(201)
  signup(@Body() body: unknown) {
    return this.auth.signup(body);
  }

  @Public()
  @RateLimit({ name: 'login', limit: 20, windowSeconds: 900, key: usernameOf })
  @Post('login')
  @HttpCode(200)
  login(@Body() body: unknown) {
    return this.auth.login(body);
  }

  @Public()
  @RateLimit({ name: 'google', limit: 30, windowSeconds: 900 })
  @Post('google')
  @HttpCode(200)
  google(@Body() body: unknown) {
    return this.auth.signInWithGoogle(body);
  }

  @Public()
  @RateLimit({ name: 'refresh', limit: 60, windowSeconds: 60 })
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() body: unknown) {
    return this.auth.refresh(body);
  }

  @Post('logout')
  @HttpCode(204)
  async logout() {
    await this.auth.logout();
  }

  @Post('change-password')
  @HttpCode(204)
  async changePassword(@Body() body: unknown) {
    await this.auth.changePassword(body);
  }

  @Public()
  @RateLimit({ name: 'forgot', limit: 10, windowSeconds: 900 })
  @Post('password/forgot')
  @HttpCode(202)
  async forgot(@Body() body: unknown) {
    await this.auth.forgotPassword(body);
  }

  @Public()
  @RateLimit({ name: 'reset', limit: 10, windowSeconds: 900 })
  @Post('password/reset')
  @HttpCode(204)
  async reset(@Body() body: unknown) {
    await this.auth.resetPassword(body);
  }

}

/** The https page the reset email's button opens (GET /v1/reset-password): it hands the token to the app. */
@Controller()
export class ResetLandingController {
  constructor(@Inject(ENV) private readonly env: Env) {}

  @Public()
  @RateLimit({ name: 'reset-page', limit: 30, windowSeconds: 900 })
  @Get('reset-password')
  page(@Query('token') token: unknown, @Res() res: Response) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (typeof token !== 'string' || !/^reset_[\w-]{16,200}$/.test(token)) {
      res.status(404).type('text').send('Not found');
      return;
    }
    res.status(200).type('html').send(resetLandingHtml(token, this.env.PUBLIC_WEB_URL));
  }
}
