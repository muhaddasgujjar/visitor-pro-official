import { Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';

import { AlertsController, DevicesController } from './alerts/alerts.controller';
import { AlertsService } from './alerts/alerts.service';
import { Push } from './alerts/push';
import { AuthController, ResetLandingController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { GoogleVerifier } from './auth/google';
import { Mailer } from './auth/mailer';
import { TRANSPORT, transportFor } from './delivery/transport';
import { TokensService } from './auth/tokens.service';
import { pinoParams } from './common/logger';
import { RedisService } from './common/redis.service';
import { ENV, type Env } from './config/env';
import { ApiInterceptor } from './context/api.interceptor';
import { ErrorFilter } from './context/error.filter';
import { IdempotencyService } from './context/idempotency.service';
import { DbService } from './db/db.service';
import { EmergencyController, EmergencyService } from './emergency/emergency.service';
import { AuditController, AuditService } from './audit/audit.service';
import { EquipmentController, EquipmentService } from './equipment/equipment.service';
import { FilesController, FilesService } from './files/files.controller';
import { StorageService } from './files/storage.service';
import { HealthController } from './health/health.controller';
import { KeysService } from './keys/keys.service';
import { LiveGateway } from './live/live.gateway';
import { MeController } from './me/me.controller';
import { MembersController } from './members/members.controller';
import { MembersService } from './members/members.service';
import { OrgsController } from './orgs/orgs.controller';
import { OrgsService } from './orgs/orgs.service';
import { Messenger } from './passes/messenger';
import { PassesController } from './passes/passes.controller';
import { PassesService } from './passes/passes.service';
import { ReportsController, ReportsService } from './reports/reports.service';
import { ReportSchedulesController, ReportSchedulesService } from './reports/schedules';
import { PlaybookController, PlaybookService } from './playbooks/playbook.service';
import { RequestsController, RequestsService } from './requests/requests.service';
import { SettingsController, SettingsService } from './settings/settings.controller';
import { VisitsController } from './visits/visits.controller';
import { VisitsService } from './visits/visits.service';
import { DataRightsController, DataRightsService } from './visitors/data-rights.service';
import { WatchlistController, WatchlistService } from './watchlist/watchlist.service';

@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [LoggerModule.forRoot(pinoParams(env.LOG_LEVEL))],
      controllers: [HealthController, AuthController, ResetLandingController, MeController, OrgsController, MembersController, SettingsController, VisitsController, FilesController, PassesController,
        RequestsController, AlertsController, DevicesController, WatchlistController, EmergencyController,
        EquipmentController, ReportsController, ReportSchedulesController, PlaybookController, AuditController, DataRightsController],
      providers: [
        { provide: ENV, useValue: env },
        { provide: TRANSPORT, useFactory: () => transportFor(env) },
        DbService,
        RedisService,
        TokensService,
        IdempotencyService,
        Mailer,
        AuthService,
        GoogleVerifier,
        OrgsService,
        MembersService,
        SettingsService,
        KeysService,
        StorageService,
        VisitsService,
        FilesService,
        Messenger,
        PassesService,
        Push,
        AlertsService,
        RequestsService,
        WatchlistService,
        EmergencyService,
        EquipmentService,
        ReportsService,
        ReportSchedulesService,
        PlaybookService,
        AuditService,
        LiveGateway,
        DataRightsService,
        { provide: APP_INTERCEPTOR, useClass: ApiInterceptor },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    };
  }
}
