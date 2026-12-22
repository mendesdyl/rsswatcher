import { readEnvSecret } from '../env.js';
import { DEFAULT_SESSION_HOURS } from './session.js';

export class AuthConfigError extends Error {}

export interface OidcConfig {
  issuerUrl: string;
  clientId: string;
  clientSecret: string;
  publicUrl: string; // no trailing slash
  scopes: string;
  groupsClaim: string;
  allowedGroups: string[];
  allowedEmails: string[]; // lowercased
  allowAny: boolean;
  sessionSecret: string;
  sessionTtlSeconds: number;
  secureCookies: boolean;
}

export interface AuthConfig {
  mode: 'open' | 'oidc';
  trustProxy?: boolean | number | string;
  oidc?: OidcConfig;
}

type Env = Record<string, string | undefined>;

/** Thin wrapper over the shared readEnvSecret that reports problems as AuthConfigError. */
export function readEnvOrFile(env: Env, name: string): string | undefined {
  try {
    return readEnvSecret(name, env);
  } catch (error) {
    throw new AuthConfigError(error instanceof Error ? error.message : String(error));
  }
}

function list(value: string | undefined): string[] {
  return (value ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

function parseTrustProxy(value: string | undefined): AuthConfig['trustProxy'] {
  if (value === undefined || value === '') return undefined;
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return parseInt(value, 10);
  return value;
}

const MAX_SESSION_HOURS = 720; // 30 days

function parseSessionTtl(value: string | undefined): number {
  const hours = value?.trim() ? Number(value) : DEFAULT_SESSION_HOURS;
  const seconds = Math.round(hours * 3600);
  if (!(seconds >= 60 && hours <= MAX_SESSION_HOURS)) {
    throw new AuthConfigError(
      `RSS_WATCHER_SESSION_HOURS must be a number of hours between one minute (0.02) and ${MAX_SESSION_HOURS}`
    );
  }
  return seconds;
}

const BASIC_VARS = [
  'RSS_WATCHER_BASIC_AUTH_USER',
  'RSS_WATCHER_BASIC_AUTH_PASSWORD',
  'RSS_WATCHER_BASIC_AUTH_PASSWORD_HASH',
];

/** True if any basic auth variable (or its _FILE variant) is set. */
export function hasBasicAuthConfig(env: Env): boolean {
  return BASIC_VARS.some((n) => [env[n], env[`${n}_FILE`]].some((v) => v !== undefined && v !== ''));
}

const OIDC_VARS = [
  'ISSUER_URL', 'CLIENT_ID', 'CLIENT_SECRET', 'PUBLIC_URL', 'SCOPES',
  'GROUPS_CLAIM', 'ALLOWED_GROUPS', 'ALLOWED_EMAILS', 'ALLOW_ANY',
].map((v) => `RSS_WATCHER_OIDC_${v}`);

export function resolveAuthConfig(env: Env = process.env): AuthConfig {
  const trustProxy = parseTrustProxy(env.RSS_WATCHER_TRUST_PROXY);
  const oidcIntent = OIDC_VARS.some((v) => env[v] || env[`${v}_FILE`]);
  const basicIntent = hasBasicAuthConfig(env);

  if (!oidcIntent) return { mode: 'open', trustProxy };

  if (basicIntent) {
    throw new AuthConfigError(
      'Both basic auth (RSS_WATCHER_BASIC_AUTH_USER) and OIDC (RSS_WATCHER_OIDC_*) are configured. Configure exactly one Access Mode.'
    );
  }

  const issuerUrl = readEnvOrFile(env, 'RSS_WATCHER_OIDC_ISSUER_URL');
  const clientId = readEnvOrFile(env, 'RSS_WATCHER_OIDC_CLIENT_ID');
  const clientSecret = readEnvOrFile(env, 'RSS_WATCHER_OIDC_CLIENT_SECRET');
  const publicUrlRaw = readEnvOrFile(env, 'RSS_WATCHER_OIDC_PUBLIC_URL');
  const missing = [
    ['RSS_WATCHER_OIDC_ISSUER_URL', issuerUrl],
    ['RSS_WATCHER_OIDC_CLIENT_ID', clientId],
    ['RSS_WATCHER_OIDC_CLIENT_SECRET', clientSecret],
    ['RSS_WATCHER_OIDC_PUBLIC_URL', publicUrlRaw],
  ].filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) {
    throw new AuthConfigError(`OIDC is partially configured. Missing: ${missing.join(', ')}`);
  }

  let publicUrl: URL;
  try {
    publicUrl = new URL(publicUrlRaw!);
  } catch {
    throw new AuthConfigError('RSS_WATCHER_OIDC_PUBLIC_URL is not a valid URL');
  }
  if (publicUrl.protocol !== 'http:' && publicUrl.protocol !== 'https:') {
    throw new AuthConfigError('RSS_WATCHER_OIDC_PUBLIC_URL must be http(s)');
  }

  const sessionSecret = readEnvOrFile(env, 'RSS_WATCHER_SESSION_SECRET');
  if (!sessionSecret) {
    throw new AuthConfigError('OIDC requires RSS_WATCHER_SESSION_SECRET (or _FILE), at least 32 characters');
  }
  if (sessionSecret.length < 32) {
    throw new AuthConfigError('RSS_WATCHER_SESSION_SECRET must be at least 32 characters');
  }

  const allowedGroups = list(env.RSS_WATCHER_OIDC_ALLOWED_GROUPS);
  const allowedEmails = list(env.RSS_WATCHER_OIDC_ALLOWED_EMAILS).map((e) => e.toLowerCase());
  const allowAny = env.RSS_WATCHER_OIDC_ALLOW_ANY === 'true';
  if (!allowAny && allowedGroups.length === 0 && allowedEmails.length === 0) {
    throw new AuthConfigError(
      'OIDC requires an allowlist: set RSS_WATCHER_OIDC_ALLOWED_GROUPS and/or RSS_WATCHER_OIDC_ALLOWED_EMAILS, or RSS_WATCHER_OIDC_ALLOW_ANY=true to allow every user the IdP authenticates'
    );
  }

  return {
    mode: 'oidc',
    trustProxy,
    oidc: {
      issuerUrl: issuerUrl!,
      clientId: clientId!,
      clientSecret: clientSecret!,
      publicUrl: publicUrl.origin + publicUrl.pathname.replace(/\/+$/, ''),
      scopes: env.RSS_WATCHER_OIDC_SCOPES?.trim() || 'openid profile email',
      groupsClaim: env.RSS_WATCHER_OIDC_GROUPS_CLAIM?.trim() || 'groups',
      allowedGroups,
      allowedEmails,
      allowAny,
      sessionSecret,
      sessionTtlSeconds: parseSessionTtl(env.RSS_WATCHER_SESSION_HOURS),
      secureCookies: publicUrl.protocol === 'https:',
    },
  };
}
