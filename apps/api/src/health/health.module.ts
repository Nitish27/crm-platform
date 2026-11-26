import { Module } from '@nestjs/common';
import { InfrastructureModule } from '../infrastructure/infrastructure.module.js';
import { HealthService } from './health.service.js';
import { HealthController } from './health.controller.js';

@Module({
  imports: [InfrastructureModule],
  providers: [HealthService],
  controllers: [HealthController],
})
export class HealthModule {}
