import type { Request, Response, NextFunction, Router } from 'express';
import express from 'express';
import type { OidcConfig } from './config.js';
import { isAllowed } from './allowlist.js';
import {
  SESSION_COOKIE, TXN_COOKIE, ID_TOKEN_COOKIE, TXN_TTL_SECONDS, MAX_COOKIE_VALUE,
  deriveKey, seal, open, parseCookies, serializeCookie, sanitizeReturnTo,
  type SessionPayload, type TxnPayload, type IdTokenPayload,
} from './session.js';
import {
  type OidcProvider, createOpenIdProvider, redirectUri,
  randomPKCECodeVerifier, calculatePKCECodeChallenge, randomState, randomNonce,
} from './provider.js';

/** Signing out must work even if the provider is unreachable, so don't wait long for it. */
const LOGOUT_PROVIDER_TIMEOUT_MS = 3000;

const PAGE_STYLE = 'font-family:system-ui,sans-serif;max-width:32rem;margin:4rem auto;padding:0 1rem';

function page(title: string, body: string): string {
  return `<!doctype html><meta charset="utf-8"><title>${title}</title><body style="${PAGE_STYLE}"><h1>${title}</h1>${body}</body>`;
}

export interface OidcAuth {
  router: Router;
  middleware: (req: Request, res: Response, next: NextFunction) => void;
}

export function createOidcAuth(cfg: OidcConfig, provider: OidcProvider = createOpenIdProvider(cfg)): OidcAuth {
  const sessionKey = deriveKey(cfg.sessionSecret, 'session');
  const txnKey = deriveKey(cfg.sessionSecret, 'txn');
  const idTokenKey = deriveKey(cfg.sessionSecret, 'idtoken');
  const now = () => Math.floor(Date.now() / 1000);

  const clearSession = () =>
    serializeCookie(SESSION_COOKIE, '', { maxAge: 0, secure: cfg.secureCookies });
  const clearTxn = () =>
    serializeCookie(TXN_COOKIE, '', { maxAge: 0, secure: cfg.secureCookies, path: '/auth' });
  const clearIdToken = () =>
    serializeCookie(ID_TOKEN_COOKIE, '', { maxAge: 0, secure: cfg.secureCookies, path: '/auth' });

  /** Logout still works without the token, so one too big for a cookie is dropped, not an error. */
  const idTokenCookie = (idToken: string | undefined, exp: number) => {
    const payload: IdTokenPayload | undefined = idToken ? { idToken, exp } : undefined;
    const sealed = payload && seal(payload, idTokenKey);
    if (!sealed || sealed.length > MAX_COOKIE_VALUE) return clearIdToken();
    return serializeCookie(ID_TOKEN_COOKIE, sealed, {
      maxAge: cfg.sessionTtlSeconds, secure: cfg.secureCookies, path: '/auth',
    });
  };

  const getSession = (req: Request) => {
    const s = open<SessionPayload>(parseCookies(req.headers.cookie)[SESSION_COOKIE], sessionKey);
    // Issued under a longer RSS_WATCHER_SESSION_HOURS: shortening it applies at once.
    return s && s.exp <= now() + cfg.sessionTtlSeconds ? s : null;
  };

  const router = express.Router();

  router.get('/auth/login', async (req, res) => {
    try {
      const codeVerifier = randomPKCECodeVerifier();
      const txn: TxnPayload = {
        state: randomState(),
        nonce: randomNonce(),
        codeVerifier,
        returnTo: sanitizeReturnTo(req.query.returnTo),
        exp: now() + TXN_TTL_SECONDS,
      };
      const url = await provider.authorizationUrl({
        state: txn.state,
        nonce: txn.nonce,
        codeChallenge: await calculatePKCECodeChallenge(codeVerifier),
      });
      res.setHeader(
        'Set-Cookie',
        serializeCookie(TXN_COOKIE, seal(txn, txnKey), {
          maxAge: TXN_TTL_SECONDS, secure: cfg.secureCookies, path: '/auth',
        })
      );
      res.redirect(302, url);
    } catch (err) {
      console.error('OIDC login failed:', err instanceof Error ? err.message : 'unknown error');
      res.status(502).type('html').send(page('Sign-in unavailable', '<p>Could not reach the identity provider.</p>'));
    }
  });

  router.get('/auth/callback', async (req, res) => {
    const txn = open<TxnPayload>(parseCookies(req.headers.cookie)[TXN_COOKIE], txnKey);
    if (!txn) {
      res.setHeader('Set-Cookie', clearTxn());
      res.status(400).type('html').send(page('Sign-in expired', '<p><a href="/auth/login">Try again</a></p>'));
      return;
    }
    try {
      const callbackUrl = new URL(`${cfg.publicUrl}/auth/callback`);
      for (const [k, v] of Object.entries(req.query)) {
        if (typeof v === 'string') callbackUrl.searchParams.set(k, v);
      }
      const { claims, idToken } = await provider.exchange(callbackUrl, {
        state: txn.state, nonce: txn.nonce, codeVerifier: txn.codeVerifier,
      });

      if (!claims.sub || !isAllowed(claims, cfg)) {
        res.setHeader('Set-Cookie', [clearTxn(), clearSession(), clearIdToken()]);
        res.status(403).type('html').send(
          page('Access denied', '<p>Your account is not permitted to use this application.</p>')
        );
        return;
      }

      const session: SessionPayload = {
        sub: claims.sub,
        email: typeof claims.email === 'string' ? claims.email : undefined,
        name: typeof claims.name === 'string' ? claims.name : undefined,
        exp: now() + cfg.sessionTtlSeconds,
      };
      res.setHeader('Set-Cookie', [
        clearTxn(),
        serializeCookie(SESSION_COOKIE, seal(session, sessionKey), {
          maxAge: cfg.sessionTtlSeconds, secure: cfg.secureCookies,
        }),
        idTokenCookie(idToken, session.exp),
      ]);
      res.redirect(302, sanitizeReturnTo(txn.returnTo));
    } catch (err) {
      console.error('OIDC callback failed:', err instanceof Error ? err.message : 'unknown error');
      res.setHeader('Set-Cookie', clearTxn());
      res.status(400).type('html').send(
        page('Sign-in failed', '<p><a href="/auth/login">Try again</a></p>')
      );
    }
  });

  router.post('/auth/logout', async (req, res) => {
    const idToken = open<IdTokenPayload>(parseCookies(req.headers.cookie)[ID_TOKEN_COOKIE], idTokenKey)?.idToken;
    let target = '/auth/logged-out';
    let timer: NodeJS.Timeout | undefined;
    try {
      const timeout = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('identity provider timed out')), LOGOUT_PROVIDER_TIMEOUT_MS);
      });
      target = (await Promise.race([provider.endSessionUrl(idToken), timeout])) ?? target;
    } catch (err) {
      console.warn('OIDC provider logout skipped:', err instanceof Error ? err.message : 'unknown error');
    } finally {
      clearTimeout(timer);
    }
    res.setHeader('Set-Cookie', [clearSession(), clearIdToken()]);
    res.redirect(303, target);
  });

  router.get('/auth/logged-out', (_req, res) => {
    res.type('html').send(page('Signed out', '<p><a href="/auth/login">Sign in again</a></p>'));
  });

  router.get('/api/auth/me', (req, res) => {
    const s = getSession(req);
    if (!s) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    res.json({ mode: 'oidc', user: { name: s.name ?? s.email ?? s.sub, email: s.email } });
  });

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    // Real /auth/* routes were handled by the router; anything else there needs a session too.
    if (getSession(req)) return next();
    if (req.path.startsWith('/api/') || req.path === '/api') {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      res.redirect(302, `/auth/login?returnTo=${encodeURIComponent(req.originalUrl)}`);
      return;
    }
    res.status(401).json({ error: 'Authentication required' });
  };

  return { router, middleware };
}

export { redirectUri };
