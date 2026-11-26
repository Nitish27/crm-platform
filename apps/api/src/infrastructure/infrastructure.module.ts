import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module.js';
import { DatabaseService } from './database.service.js';
import { RedisService } from './redis.service.js';

@Module({
  imports: [ConfigModule],
  providers: [DatabaseService, RedisService],
  exports: [DatabaseService, RedisService],
})
export class InfrastructureModule {}
