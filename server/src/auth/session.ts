import crypto from 'crypto';

export const SESSION_COOKIE = 'rsw_session';
export const TXN_COOKIE = 'rsw_txn';
export const ID_TOKEN_COOKIE = 'rsw_idt';
export const DEFAULT_SESSION_HOURS = 4;
/** Browsers silently drop cookies over 4096 bytes; leave room for the name and attributes. */
export const MAX_COOKIE_VALUE = 3800;
export const TXN_TTL_SECONDS = 10 * 60;

export interface SessionPayload {
  sub: string;
  email?: string;
  name?: string;
  exp: number; // unix seconds
}

/** The ID token, kept only to send back as `id_token_hint` on logout. */
export interface IdTokenPayload {
  idToken: string;
  exp: number;
}

export interface TxnPayload {
  state: string;
  nonce: string;
  codeVerifier: string;
  returnTo: string;
  exp: number;
}

export function deriveKey(secret: string, purpose: 'session' | 'txn' | 'idtoken'): Buffer {
  return Buffer.from(
    crypto.hkdfSync('sha256', secret, 'rss-watcher', `rss-watcher ${purpose} cookie v1`, 32)
  );
}

/** AES-256-GCM; output is base64url(iv | tag | ciphertext). */
export function seal(payload: object, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ct = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ct]).toString('base64url');
}

/** Returns the payload, or null if tampered, malformed or expired. */
export function open<T extends { exp: number }>(
  token: string | undefined,
  key: Buffer,
  nowSeconds = Math.floor(Date.now() / 1000)
): T | null {
  if (!token) return null;
  try {
    const raw = Buffer.from(token, 'base64url');
    if (raw.length < 12 + 16 + 1) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    const pt = Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]);
    const payload = JSON.parse(pt.toString('utf8')) as T;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const name = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (name && !(name in out)) out[name] = value;
  }
  return out;
}

export function serializeCookie(
  name: string,
  value: string,
  opts: { maxAge: number; secure: boolean; path?: string }
): string {
  const parts = [
    `${name}=${value}`,
    `Path=${opts.path ?? '/'}`,
    `Max-Age=${opts.maxAge}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

/** Only same-origin relative paths; anything else becomes "/". */
export function sanitizeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2000) return '/';
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/';
  for (let i = 0; i < value.length; i++) if (value.charCodeAt(i) < 0x20) return '/';
  if (value.startsWith('/auth/')) return '/';
  return value;
}
