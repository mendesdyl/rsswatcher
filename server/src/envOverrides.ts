import type { EnvLockableSetting } from 'shared/types.js';
import { AppConfig } from './types.js';

type Env = Record<string, string | undefined>;

export const ENV_SETTINGS: Record<EnvLockableSetting, string> = {
  ntfyServerAddress: 'RSS_WATCHER_NTFY_SERVER_ADDRESS',
  defaultNtfyTopic: 'RSS_WATCHER_DEFAULT_TOPIC',
  checkIntervalMinutes: 'RSS_WATCHER_CHECK_INTERVAL_MINUTES',
};

export interface EnvOverrides {
  values: Partial<Pick<AppConfig, EnvLockableSetting>>;
  locked: EnvLockableSetting[];
}

/** Reads the settings that environment variables override. Invalid values are ignored with a warning. */
export function readEnvOverrides(env: Env = process.env): EnvOverrides {
  const values: EnvOverrides['values'] = {};
  const server = env[ENV_SETTINGS.ntfyServerAddress]?.trim();
  if (server) values.ntfyServerAddress = server;
  const topic = env[ENV_SETTINGS.defaultNtfyTopic]?.trim();
  if (topic) values.defaultNtfyTopic = topic;
  const interval = env[ENV_SETTINGS.checkIntervalMinutes]?.trim();
  if (interval) {
    if (/^\d+$/.test(interval) && parseInt(interval, 10) >= 1) {
      values.checkIntervalMinutes = parseInt(interval, 10);
    } else {
      console.warn(`Ignoring ${ENV_SETTINGS.checkIntervalMinutes}: must be a whole number of minutes, at least 1`);
    }
  }
  return { values, locked: Object.keys(values) as EnvLockableSetting[] };
}

/** The config as the app uses it: stored values with environment overrides on top. */
export function applyEnvOverrides(stored: AppConfig, overrides: EnvOverrides): AppConfig {
  return { ...stored, ...overrides.values };
}

/** Before saving, put back the stored value of every env-locked setting, so env values never reach config.json. */
export function keepStoredLockedValues(incoming: AppConfig, stored: AppConfig, overrides: EnvOverrides): AppConfig {
  const result = { ...incoming };
  for (const key of overrides.locked) {
    (result as unknown as Record<string, unknown>)[key] = stored[key];
  }
  return result;
}
