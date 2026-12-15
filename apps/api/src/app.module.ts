import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { ConfigModule } from './config/config.module.js';
import { APP_CONFIG, type AppConfig } from './config/environment.js';
import { HealthModule } from './health/health.module.js';
import { AuthModule } from './auth/auth.module.js';
import { OrganizationsModule } from './organizations/organizations.module.js';
import { CollaborationModule } from './collaboration/collaboration.module.js';
import { SettingsModule } from './settings/settings.module.js';
import { CrmModule } from './crm/crm.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { DirectoryModule } from './directory/directory.module.js';
import { WorkflowModule } from './workflows/workflow.module.js';
import { ReportingModule } from './reporting/reporting.module.js';
import { BillingModule } from './billing/billing.module.js';
import { PlatformModule } from './platform/platform.module.js';
import { McpModule } from './mcp/mcp.module.js';
import { CrmAssistantModule } from './assistant/crm-assistant.module.js';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        pinoHttp: {
          level: config.LOG_LEVEL,
          genReqId: (_request, response) => {
            const id = randomUUID();
            response.setHeader('x-request-id', id);
            return id;
          },
          redact: [
            'req.headers.authorization',
            'req.headers.cookie',
            'res.headers["set-cookie"]',
            'password',
            'passwordHash',
            'token',
            'tokenHash',
          ],
          serializers: {
            req: (req: { id: string; method: string; url: string }) => ({
              id: req.id,
              method: req.method,
              path: req.url?.split('?')[0],
            }),
            res: (res: { statusCode: number }) => ({
              statusCode: res.statusCode,
            }),
            // Driver errors can contain credentials; retain only safe diagnostics.
            err: (error: { name?: string }) => ({
              type: error.name ?? 'Error',
            }),
          },
        },
      }),
    }),
    HealthModule,
    AuthModule,
    OrganizationsModule,
    CollaborationModule,
    SettingsModule,
    CrmModule,
    DashboardModule,
    DirectoryModule,
    CrmAssistantModule,
    McpModule,
    WorkflowModule,
    ReportingModule,
    BillingModule,
    PlatformModule,
  ],
})
export class AppModule {}
