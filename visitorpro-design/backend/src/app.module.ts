import { Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';

import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { Mailer } from './auth/mailer';
import { TokensService } from './auth/tokens.service';
import { pinoParams } from './common/logger';
import { RedisService } from './common/redis.service';
import { ENV, type Env } from './config/env';
import { ApiInterceptor } from './context/api.interceptor';
import { ErrorFilter } from './context/error.filter';
import { IdempotencyService } from './context/idempotency.service';
import { DbService } from './db/db.service';
import { FilesController, FilesService } from './files/files.controller';
import { StorageService } from './files/storage.service';
import { HealthController } from './health/health.controller';
import { KeysService } from './keys/keys.service';
import { MeController } from './me/me.controller';
import { MembersController } from './members/members.controller';
import { MembersService } from './members/members.service';
import { OrgsController } from './orgs/orgs.controller';
import { OrgsService } from './orgs/orgs.service';
import { Messenger } from './passes/messenger';
import { PassesController } from './passes/passes.controller';
import { PassesService } from './passes/passes.service';
import { SettingsController, SettingsService } from './settings/settings.controller';
import { VisitsController } from './visits/visits.controller';
import { VisitsService } from './visits/visits.service';

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [LoggerModule.forRoot(pinoParams(env.LOG_LEVEL))],
      controllers: [HealthController, AuthController, MeController, OrgsController, MembersController, SettingsController, VisitsController, FilesController, PassesController],
      providers: [
        { provide: ENV, useValue: env },
        DbService,
        RedisService,
        TokensService,
        IdempotencyService,
        Mailer,
        AuthService,
        OrgsService,
        MembersService,
        SettingsService,
        KeysService,
        StorageService,
        VisitsService,
        FilesService,
        Messenger,
        PassesService,
        { provide: APP_INTERCEPTOR, useClass: ApiInterceptor },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    };
  }
}
