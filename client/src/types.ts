import type { EnvLockableSetting, FeedConfig, NtfyAuthSettings, NtfyAuthView } from '../../shared/types';

export type { FeedStatus } from '../../shared/types';

/** GET /api/config response. */
export interface AppConfig {
  feeds: FeedConfig[];
  ntfyServerAddress: string;
  checkIntervalMinutes: number;
  defaultNtfyTopic: string;
  ntfyAuth?: NtfyAuthView;
  envLocked?: EnvLockableSetting[];
}

export type { NtfyAuthSettings };

export const ENV_VAR_NAMES: Record<EnvLockableSetting, string> = {
  ntfyServerAddress: 'RSS_WATCHER_NTFY_SERVER_ADDRESS',
  defaultNtfyTopic: 'RSS_WATCHER_DEFAULT_TOPIC',
  checkIntervalMinutes: 'RSS_WATCHER_CHECK_INTERVAL_MINUTES',
};
