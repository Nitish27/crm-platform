import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { APP_CONFIG, type AppConfig } from './config/environment.js';
import { configureApp } from './common/configure-app.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get<AppConfig>(APP_CONFIG);
  app.useLogger(app.get(Logger));
  configureApp(app, config);
  app.enableShutdownHooks();

  if (config.NODE_ENV !== 'production') {
    const options = new DocumentBuilder()
      .setTitle('CRM Platform API')
      .setDescription(
        'Phase 1 foundation. Only implemented operations are exposed.',
      )
      .setVersion('0.1.0')
      .addCookieAuth('crm_session')
      .build();
    SwaggerModule.setup('api/docs', app, () =>
      SwaggerModule.createDocument(app, options),
    );
  }

  await app.listen(config.API_PORT, config.API_HOST);
}

bootstrap().catch(() => {
  process.stderr.write(
    'API startup failed. Check the project environment configuration.\n',
  );
  process.exitCode = 1;
});
