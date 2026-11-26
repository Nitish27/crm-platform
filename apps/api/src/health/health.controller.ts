import { Controller, Get, Inject, Res } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Liveness, Readiness } from '@crm/contracts';
import type { Response } from 'express';
import { HealthService } from './health.service.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(@Inject(HealthService) private readonly health: HealthService) {}

  @Get('live')
  @ApiOkResponse({
    description: 'Process liveness; independent of external dependencies.',
  })
  liveness(): Liveness {
    return this.health.liveness();
  }

  @Get('ready')
  @ApiOkResponse({ description: 'PostgreSQL and Redis are available.' })
  @ApiServiceUnavailableResponse({
    description:
      'One or more dependencies are unavailable. No sensitive diagnostics are exposed.',
  })
  async readiness(
    @Res({ passthrough: true }) response: Response,
  ): Promise<Readiness> {
    const result = await this.health.readiness();
    response.status(result.status === 'ok' ? 200 : 503);
    return result;
  }
}
