import { NtfyAuthSettings, NtfyAuthType, NtfyAuthUpdate, NtfyAuthView } from 'shared/types.js';
import { readEnvSecret } from './env.js';
import { Secrets } from './secrets.js';

export interface EffectiveCredentials {
  type: NtfyAuthType;
  username: string;
  secret: string;
  fromEnv: boolean;
}

const TYPES: NtfyAuthType[] = ['none', 'token', 'basic'];

export function normalizeAuthSettings(input: unknown): NtfyAuthSettings {
  const obj = (input ?? {}) as Partial<NtfyAuthSettings>;
  const type = TYPES.includes(obj.type as NtfyAuthType) ? (obj.type as NtfyAuthType) : 'none';
  const username = typeof obj.username === 'string' ? obj.username : undefined;
  return username ? { type, username } : { type };
}

/** Environment overrides win over stored settings. */
export function resolveCredentials(
  stored: NtfyAuthSettings | undefined,
  secrets: Secrets,
  env: NodeJS.ProcessEnv = process.env
): EffectiveCredentials {
  const envToken = readEnvSecret('RSS_WATCHER_NTFY_TOKEN', env);
  const envUser = readEnvSecret('RSS_WATCHER_NTFY_USERNAME', env);
  const envPass = readEnvSecret('RSS_WATCHER_NTFY_PASSWORD', env);
  const settings = normalizeAuthSettings(stored);

  if (envToken !== undefined) {
    return { type: 'token', username: '', secret: envToken, fromEnv: true };
  }
  if (envUser !== undefined || envPass !== undefined) {
    return {
      type: 'basic',
      username: envUser ?? settings.username ?? '',
      secret: envPass ?? secrets.ntfySecret ?? '',
      fromEnv: true,
    };
  }
  return {
    type: settings.type,
    username: settings.username ?? '',
    secret: secrets.ntfySecret ?? '',
    fromEnv: false,
  };
}

/** Returns the Authorization header value, or undefined when no auth applies. */
export function buildAuthHeader(creds: EffectiveCredentials): string | undefined {
  if (creds.type === 'token' && creds.secret) {
    return `Bearer ${creds.secret}`;
  }
  if (creds.type === 'basic' && creds.username && creds.secret) {
    return `Basic ${Buffer.from(`${creds.username}:${creds.secret}`, 'utf8').toString('base64')}`;
  }
  return undefined;
}

/** Shape returned to API clients. Never includes the secret. */
export function toAuthView(creds: EffectiveCredentials): NtfyAuthView {
  return {
    type: creds.type,
    username: creds.username,
    secretSet: creds.secret !== '',
    fromEnv: creds.fromEnv,
  };
}

export interface AuthUpdateResult {
  settings: NtfyAuthSettings;
  /** undefined = leave secrets.json untouched; '' = clear */
  secret: string | undefined;
}

/**
 * Apply a POSTed ntfyAuth update. Returns null when ignored (env-managed).
 * Absent secret keeps the existing one; empty secret clears it; switching to
 * 'none' always clears it.
 */
export function applyAuthUpdate(
  update: NtfyAuthUpdate | undefined,
  current: NtfyAuthSettings | undefined,
  fromEnv: boolean
): AuthUpdateResult | null {
  if (fromEnv) return null;
  if (update === undefined || update === null || typeof update !== 'object') {
    return { settings: normalizeAuthSettings(current), secret: undefined };
  }
  const settings = normalizeAuthSettings(update);
  if (settings.type === 'none') {
    return { settings: { type: 'none' }, secret: '' };
  }
  if (settings.type === 'token') delete settings.username;
  const secret = typeof update.secret === 'string' ? update.secret : undefined;
  return { settings, secret };
}
