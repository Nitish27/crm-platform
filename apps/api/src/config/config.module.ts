import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, parseEnvironment } from './environment.js';

@Global()
@Module({
  providers: [
    { provide: APP_CONFIG, useFactory: () => parseEnvironment(process.env) },
  ],
  exports: [APP_CONFIG],
})
export class ConfigModule {}
