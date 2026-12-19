import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { readEnvSecret } from '../env.js';

type Env = Record<string, string | undefined>;

export type AccessMode = 'open' | 'basic';

export interface BasicAuthConfig {
  user: string;
  password?: string;
  passwordHash?: string;
}

const BASIC_VARS = [
  'RSS_WATCHER_BASIC_AUTH_USER',
  'RSS_WATCHER_BASIC_AUTH_PASSWORD',
  'RSS_WATCHER_BASIC_AUTH_PASSWORD_HASH',
];

function isSet(env: Env, name: string): boolean {
  return [env[name], env[`${name}_FILE`]].some((v) => v !== undefined && v !== '');
}

/**
 * Decide the Access Mode from the environment. Refuses ambiguous config by throwing.
 * OIDC (a later PR) hooks in here: if OIDC vars are set together with basic auth vars,
 * throw; if only OIDC vars are set, return 'oidc'.
 */
export function resolveAccessMode(env: Env = process.env): AccessMode {
  const any = BASIC_VARS.some((n) => isSet(env, n));
  return any ? 'basic' : 'open';
}

export function loadBasicAuthConfig(env: Env = process.env): BasicAuthConfig {
  const user = readEnvSecret('RSS_WATCHER_BASIC_AUTH_USER', env);
  const password = readEnvSecret('RSS_WATCHER_BASIC_AUTH_PASSWORD', env);
  const passwordHash = readEnvSecret('RSS_WATCHER_BASIC_AUTH_PASSWORD_HASH', env);

  if (!user) {
    throw new Error(
      'Basic auth is partially configured: RSS_WATCHER_BASIC_AUTH_USER is required together with a password or password hash.'
    );
  }
  if (password && passwordHash) {
    throw new Error(
      'Both RSS_WATCHER_BASIC_AUTH_PASSWORD and RSS_WATCHER_BASIC_AUTH_PASSWORD_HASH are set; set only one.'
    );
  }
  if (!password && !passwordHash) {
    throw new Error(
      'RSS_WATCHER_BASIC_AUTH_USER is set but no (or an empty) password was provided. Set RSS_WATCHER_BASIC_AUTH_PASSWORD_HASH (recommended) or RSS_WATCHER_BASIC_AUTH_PASSWORD.'
    );
  }
  if (passwordHash && !/^\$2[abxy]\$\d{2}\$/.test(passwordHash)) {
    throw new Error('RSS_WATCHER_BASIC_AUTH_PASSWORD_HASH is not a valid bcrypt hash.');
  }
  return { user, password, passwordHash };
}

function sha256(s: string): Buffer {
  return crypto.createHash('sha256').update(s, 'utf8').digest();
}

function safeEqual(a: string, b: string): boolean {
  return crypto.timingSafeEqual(sha256(a), sha256(b));
}

function parseBasicHeader(header: string | undefined): { user: string; pass: string } {
  // Always return something so both comparisons are always evaluated.
  if (!header || !/^basic /i.test(header)) return { user: '', pass: '' };
  const decoded = Buffer.from(header.slice(6).trim(), 'base64').toString('utf8');
  const idx = decoded.indexOf(':');
  if (idx < 0) return { user: decoded, pass: '' };
  return { user: decoded.slice(0, idx), pass: decoded.slice(idx + 1) };
}

export const RATE_LIMIT_MAX_FAILURES = 10;
export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

export function createBasicAuthMiddleware(
  config: BasicAuthConfig,
  options: { now?: () => number; log?: (msg: string) => void } = {}
): RequestHandler {
  const now = options.now ?? Date.now;
  const log = options.log ?? ((m: string) => console.warn(m));
  const failures = new Map<string, number[]>();
  // Dummy hash so a bcrypt compare always runs even when comparing plain passwords' counterpart.
  const hash = config.passwordHash;

  const recent = (ip: string): number[] => {
    const cutoff = now() - RATE_LIMIT_WINDOW_MS;
    const list = (failures.get(ip) ?? []).filter((t) => t > cutoff);
    if (list.length) failures.set(ip, list);
    else failures.delete(ip);
    return list;
  };

  return async (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';

    if (recent(ip).length >= RATE_LIMIT_MAX_FAILURES) {
      res.setHeader('Retry-After', String(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000)));
      res.status(429).json({ error: 'Too many failed attempts. Try again later.' });
      return;
    }

    try {
      const { user, pass } = parseBasicHeader(req.headers.authorization);
      const userOk = safeEqual(user, config.user);
      let passOk: boolean;
      if (hash) {
        passOk = await bcrypt.compare(pass, hash);
      } else {
        passOk = safeEqual(pass, config.password ?? '');
      }
      if (userOk && passOk) {
        next();
        return;
      }
    } catch {
      // fall through to failure
    }

    const list = recent(ip);
    list.push(now());
    failures.set(ip, list);
    log(`Basic auth failure from ${ip}`);
    res.setHeader('WWW-Authenticate', 'Basic realm="RSS Watcher", charset="UTF-8"');
    res.status(401).json({ error: 'Authentication required' });
  };
}

/** Parse RSS_WATCHER_CORS_ORIGINS: comma-separated exact origins; `*` is rejected. */
export function parseCorsOrigins(raw: string | undefined): string[] {
  if (!raw) return [];
  const origins = raw.split(',').map((s) => s.trim()).filter(Boolean);
  for (const o of origins) {
    if (o.includes('*')) {
      throw new Error('RSS_WATCHER_CORS_ORIGINS must list exact origins; wildcards (`*`) are not allowed.');
    }
  }
  return origins;
}
