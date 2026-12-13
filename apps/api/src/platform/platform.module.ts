import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { BillingModule } from '../billing/billing.module.js';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { PlatformAccess } from './platform-access.js';
import { PlatformController } from './platform.controller.js';
import { PlatformService } from './platform.service.js';

@Module({
  imports: [AuthModule, BillingModule, InfrastructureModule],
  controllers: [PlatformController],
  providers: [PlatformAccess, PlatformService],
})
export class PlatformModule {}
