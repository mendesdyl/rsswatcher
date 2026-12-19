import type { OidcConfig } from './config.js';

export interface Claims {
  sub?: string;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  [k: string]: unknown;
}

export function isAllowed(
  claims: Claims,
  cfg: Pick<OidcConfig, 'allowAny' | 'allowedEmails' | 'allowedGroups' | 'groupsClaim'>
): boolean {
  if (cfg.allowAny) return true;

  const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : undefined;
  if (email && claims.email_verified !== false && cfg.allowedEmails.includes(email)) {
    return true;
  }

  const raw = claims[cfg.groupsClaim];
  const groups = Array.isArray(raw) ? raw.filter((g): g is string => typeof g === 'string')
    : typeof raw === 'string' ? [raw] : [];
  return groups.some((g) => cfg.allowedGroups.includes(g));
}
