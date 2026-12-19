import fs from 'fs';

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
  secureCookies: boolean;
}

export interface AuthConfig {
  mode: 'open' | 'oidc';
  trustProxy?: boolean | number | string;
  oidc?: OidcConfig;
}

type Env = Record<string, string | undefined>;

export function readEnvOrFile(env: Env, name: string): string | undefined {
  const direct = env[name];
  if (direct !== undefined && direct !== '') return direct;
  const file = env[`${name}_FILE`];
  if (file) {
    try {
      return fs.readFileSync(file, 'utf8').trim();
    } catch {
      throw new AuthConfigError(`Cannot read ${name}_FILE (${file})`);
    }
  }
  return undefined;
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

const OIDC_VARS = [
  'ISSUER_URL', 'CLIENT_ID', 'CLIENT_SECRET', 'PUBLIC_URL', 'SCOPES',
  'GROUPS_CLAIM', 'ALLOWED_GROUPS', 'ALLOWED_EMAILS', 'ALLOW_ANY',
].map((v) => `RSS_WATCHER_OIDC_${v}`);

export function resolveAuthConfig(env: Env = process.env): AuthConfig {
  const trustProxy = parseTrustProxy(env.RSS_WATCHER_TRUST_PROXY);
  const oidcIntent = OIDC_VARS.some((v) => env[v] || env[`${v}_FILE`]);
  const basicIntent = !!env.RSS_WATCHER_BASIC_AUTH_USER;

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
      secureCookies: publicUrl.protocol === 'https:',
    },
  };
}
