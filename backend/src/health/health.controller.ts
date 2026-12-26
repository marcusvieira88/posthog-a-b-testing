import { Controller, Get } from '@nestjs/common';
import { PosthogService } from '../posthog/posthog.service.js';

@Controller('health')
export class HealthController {
  constructor(private readonly posthog: PosthogService) {}

  @Get()
  check() {
    return { status: 'ok', posthog: this.posthog.enabled };
  }
}
