import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PostHog } from 'posthog-node';

export type FlagValue = string | boolean | undefined;

/**
 * Thin wrapper around posthog-node.
 *
 * - Without POSTHOG_PROJECT_API_KEY the service is disabled: flags resolve to
 *   `undefined` (callers fall back to a default) and events are dropped.
 * - With POSTHOG_PERSONAL_API_KEY the SDK evaluates flags locally (it polls
 *   the flag definitions), so a flag lookup costs no network call per request.
 */
@Injectable()
export class PosthogService implements OnModuleDestroy {
  private readonly logger = new Logger(PosthogService.name);
  private readonly client: PostHog | null;

  constructor(config: ConfigService) {
    const apiKey = config.get<string>('POSTHOG_PROJECT_API_KEY');
    const host = config.get<string>('POSTHOG_HOST', 'https://eu.i.posthog.com');
    const personalApiKey = config.get<string>('POSTHOG_PERSONAL_API_KEY');

    if (!apiKey) {
      this.logger.warn(
        'POSTHOG_PROJECT_API_KEY is not set: feature flags fall back to defaults and no events are sent.',
      );
      this.client = null;
      return;
    }

    this.client = new PostHog(apiKey, {
      host,
      personalApiKey: personalApiKey || undefined,
      flushAt: 20,
      flushInterval: 5000,
    });
    this.logger.log(
      `PostHog enabled (${host}, ${personalApiKey ? 'local' : 'remote'} flag evaluation)`,
    );
  }

  get enabled(): boolean {
    return this.client !== null;
  }

  /**
   * Returns the flag value for this user, or `undefined` if PostHog is
   * disabled, unreachable, or the flag doesn't exist.
   *
   * By default this also sends the `$feature_flag_called` exposure event that
   * PostHog experiments use to count who saw which variant.
   */
  async getFeatureFlag(
    key: string,
    distinctId: string,
    options: { sendFeatureFlagEvents?: boolean } = {},
  ): Promise<FlagValue> {
    if (!this.client) return undefined;
    try {
      return await this.client.getFeatureFlag(key, distinctId, options);
    } catch (err) {
      this.logger.error(`Failed to evaluate flag "${key}": ${String(err)}`);
      return undefined;
    }
  }

  capture(
    distinctId: string,
    event: string,
    properties: Record<string, unknown> = {},
  ): void {
    this.client?.capture({ distinctId, event, properties });
  }

  async onModuleDestroy(): Promise<void> {
    await this.client?.shutdown();
  }
}
