import { describe, it, expect, vi } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';
import request from 'supertest';
import { resolveAuthConfig, AuthConfigError } from './config.js';
import {
  deriveKey, seal, open, parseCookies, sanitizeReturnTo, SESSION_COOKIE, TXN_COOKIE, ID_TOKEN_COOKIE,
  type SessionPayload, type TxnPayload,
} from './session.js';
import { isAllowed } from './allowlist.js';
import { createApp } from '../server.js';
import { createOidcAuth } from './oidc.js';
import { createOpenIdProvider, type OidcProvider } from './provider.js';

const SECRET = 'x'.repeat(40);
const baseEnv = {
  RSS_WATCHER_OIDC_ISSUER_URL: 'https://idp.example/application/o/rss/',
  RSS_WATCHER_OIDC_CLIENT_ID: 'id',
  RSS_WATCHER_OIDC_CLIENT_SECRET: 'secret',
  RSS_WATCHER_OIDC_PUBLIC_URL: 'https://rss.example/',
  RSS_WATCHER_OIDC_ALLOWED_EMAILS: 'Me@Example.com',
  RSS_WATCHER_SESSION_SECRET: SECRET,
};

describe('resolveAuthConfig', () => {
  it('defaults to open', () => {
    expect(resolveAuthConfig({}).mode).toBe('open');
  });
  it('resolves a full OIDC config', () => {
    const c = resolveAuthConfig(baseEnv);
    expect(c.mode).toBe('oidc');
    expect(c.oidc?.publicUrl).toBe('https://rss.example');
    expect(c.oidc?.secureCookies).toBe(true);
    expect(c.oidc?.scopes).toBe('openid profile email');
    expect(c.oidc?.groupsClaim).toBe('groups');
    expect(c.oidc?.allowedEmails).toEqual(['me@example.com']);
  });
  it('parses trust proxy', () => {
    expect(resolveAuthConfig({ RSS_WATCHER_TRUST_PROXY: '1' }).trustProxy).toBe(1);
    expect(resolveAuthConfig({ RSS_WATCHER_TRUST_PROXY: 'true' }).trustProxy).toBe(true);
  });
  it('refuses partial config', () => {
    expect(() => resolveAuthConfig({ ...baseEnv, RSS_WATCHER_OIDC_CLIENT_ID: '' })).toThrow(/Missing: RSS_WATCHER_OIDC_CLIENT_ID/);
  });
  it('refuses missing or short session secret', () => {
    expect(() => resolveAuthConfig({ ...baseEnv, RSS_WATCHER_SESSION_SECRET: '' })).toThrow(AuthConfigError);
    expect(() => resolveAuthConfig({ ...baseEnv, RSS_WATCHER_SESSION_SECRET: 'short' })).toThrow(/32/);
  });
  it('refuses no allowlist unless ALLOW_ANY=true', () => {
    const env = { ...baseEnv, RSS_WATCHER_OIDC_ALLOWED_EMAILS: '' };
    expect(() => resolveAuthConfig(env)).toThrow(/allowlist/);
    expect(resolveAuthConfig({ ...env, RSS_WATCHER_OIDC_ALLOW_ANY: 'true' }).oidc?.allowAny).toBe(true);
    expect(() => resolveAuthConfig({ ...env, RSS_WATCHER_OIDC_ALLOW_ANY: 'yes' })).toThrow(/allowlist/);
  });
  it('refuses when basic auth is also configured', () => {
    expect(() => resolveAuthConfig({ ...baseEnv, RSS_WATCHER_BASIC_AUTH_USER: 'admin' })).toThrow(/exactly one/);
  });
});

describe('session length config', () => {
  const hours = (value?: string) =>
    resolveAuthConfig({ ...baseEnv, RSS_WATCHER_SESSION_HOURS: value }).oidc!.sessionTtlSeconds;
  it('defaults to four hours', () => {
    expect(hours()).toBe(4 * 60 * 60);
    expect(hours('')).toBe(4 * 60 * 60);
  });
  it('accepts whole and fractional hours', () => {
    expect(hours('12')).toBe(12 * 60 * 60);
    expect(hours('0.5')).toBe(30 * 60);
  });
  it('refuses unusable values', () => {
    for (const v of ['0', '-1', 'abc', '4h', 'Infinity', '0.0001', '721']) {
      expect(() => hours(v), v).toThrow(/RSS_WATCHER_SESSION_HOURS/);
    }
  });
});

describe('cookie sealing', () => {
  const key = deriveKey(SECRET, 'session');
  const exp = Math.floor(Date.now() / 1000) + 60;
  it('round-trips', () => {
    const p: SessionPayload = { sub: 's', email: 'a@b.c', name: 'N', exp };
    expect(open<SessionPayload>(seal(p, key), key)).toEqual(p);
  });
  it('rejects tampering', () => {
    const t = seal({ sub: 's', exp }, key);
    const buf = Buffer.from(t, 'base64url');
    buf[buf.length - 1] ^= 1;
    expect(open(buf.toString('base64url'), key)).toBeNull();
    expect(open('garbage', key)).toBeNull();
    expect(open(undefined, key)).toBeNull();
  });
  it('rejects wrong key and purpose', () => {
    const t = seal({ sub: 's', exp }, key);
    expect(open(t, deriveKey(SECRET, 'txn'))).toBeNull();
    expect(open(t, deriveKey('y'.repeat(40), 'session'))).toBeNull();
  });
  it('rejects expired', () => {
    const t = seal({ sub: 's', exp }, key);
    expect(open(t, key, exp + 1)).toBeNull();
  });
  it('parses cookies', () => {
    expect(parseCookies('a=1; b=2')).toEqual({ a: '1', b: '2' });
  });
});

describe('sanitizeReturnTo', () => {
  it('allows relative paths', () => {
    expect(sanitizeReturnTo('/')).toBe('/');
    expect(sanitizeReturnTo('/feeds?x=1#y')).toBe('/feeds?x=1#y');
  });
  it('rejects unsafe values', () => {
    for (const v of ['//evil.com', 'https://evil.com', '/\\evil.com', 'evil', '', undefined, 5, '/a\nb', '/auth/login']) {
      expect(sanitizeReturnTo(v)).toBe('/');
    }
  });
});

describe('isAllowed', () => {
  const cfg = { allowAny: false, allowedEmails: ['me@example.com'], allowedGroups: ['rss'], groupsClaim: 'groups' };
  it('matches email case-insensitively', () => {
    expect(isAllowed({ email: 'ME@Example.com' }, cfg)).toBe(true);
  });
  it('rejects unverified email', () => {
    expect(isAllowed({ email: 'me@example.com', email_verified: false }, cfg)).toBe(false);
  });
  it('matches groups', () => {
    expect(isAllowed({ groups: ['x', 'rss'] }, cfg)).toBe(true);
    expect(isAllowed({ groups: 'rss' }, cfg)).toBe(true);
    expect(isAllowed({ groups: ['x'] }, cfg)).toBe(false);
    expect(isAllowed({}, cfg)).toBe(false);
  });
  it('allow any', () => {
    expect(isAllowed({}, { ...cfg, allowAny: true })).toBe(true);
  });
});

describe('oidc app', () => {
  const oidc = resolveAuthConfig(baseEnv);
  const claims = { sub: 'u1', email: 'me@example.com', name: 'Me' };
  const provider: OidcProvider = {
    authorizationUrl: vi.fn(async (p) => `https://idp.example/authorize?state=${p.state}`),
    exchange: vi.fn(async () => ({ claims, idToken: 'id.token.value' })),
    endSessionUrl: vi.fn(async () => undefined),
  };
  const monitor = {
    getPostHistoryEntries: () => [], updateConfig: () => {}, getStatus: () => ({}),
    checkFeeds: async () => {}, sendTestNotification: async () => {},
  };
  const cm = { getConfig: () => ({}) as never, getEnvLocked: () => [], updateConfig: async () => {} };

  const build = () => createApp({ configManager: { ...cm, getSecrets: () => ({}) }, feedMonitor: monitor } as never, {});

  async function makeApp() {
    const expressMod = await import('express');
    const app = expressMod.default();
    const auth = createOidcAuth(oidc.oidc!, provider);
    app.use(auth.router);
    app.use(auth.middleware);
    app.get('/api/config', (_q, r) => { r.json({ ok: true }); });
    app.get('/', (_q, r) => { r.send('ui'); });
    return app;
  }

  it('open mode exposes /api/auth/me', async () => {
    const res = await request(build()).get('/api/auth/me');
    expect(res.body).toEqual({ mode: 'open' });
  });

  it('redirects UI requests and 401s API requests when unauthenticated', async () => {
    const app = await makeApp();
    const ui = await request(app).get('/feeds?a=1');
    expect(ui.status).toBe(302);
    expect(ui.headers.location).toBe('/auth/login?returnTo=%2Ffeeds%3Fa%3D1');
    const api = await request(app).get('/api/config');
    expect(api.status).toBe(401);
    expect(api.body).toEqual({ error: 'Authentication required' });
  });

  it('full login flow, then logout', async () => {
    const app = await makeApp();
    const login = await request(app).get('/auth/login?returnTo=//evil.com');
    expect(login.status).toBe(302);
    const txnCookie = (login.headers['set-cookie'] as unknown as string[])[0];
    expect(txnCookie).toContain('HttpOnly');
    expect(txnCookie).toContain('Secure');
    expect(txnCookie).toContain('SameSite=Lax');
    const txn = open<TxnPayload>(parseCookies(txnCookie)[TXN_COOKIE], deriveKey(SECRET, 'txn'))!;
    expect(txn.returnTo).toBe('/');

    const cb = await request(app).get('/auth/callback?code=c&state=' + txn.state)
      .set('Cookie', `${TXN_COOKIE}=${parseCookies(txnCookie)[TXN_COOKIE]}`);
    expect(cb.status).toBe(302);
    expect(cb.headers.location).toBe('/');
    expect(provider.exchange).toHaveBeenCalledWith(
      expect.any(URL), { state: txn.state, nonce: txn.nonce, codeVerifier: txn.codeVerifier }
    );
    const sess = (cb.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith(SESSION_COOKIE))!;
    const cookie = `${SESSION_COOKIE}=${parseCookies(sess)[SESSION_COOKIE]}`;

    expect((await request(app).get('/api/config').set('Cookie', cookie)).body).toEqual({ ok: true });
    const out = await request(app).post('/auth/logout').set('Cookie', cookie);
    expect(out.status).toBe(303);
    expect(out.headers.location).toBe('/auth/logged-out');
    expect(out.headers['set-cookie'][0]).toContain('Max-Age=0');
  });

  it('403s authenticated but not allowed users and sets no session', async () => {
    vi.mocked(provider.exchange).mockResolvedValueOnce({ claims: { sub: 'u2', email: 'other@example.com' }, idToken: 'x' });
    const app = await makeApp();
    const login = await request(app).get('/auth/login');
    const tc = (login.headers['set-cookie'] as unknown as string[])[0];
    const cb = await request(app).get('/auth/callback?code=c&state=s')
      .set('Cookie', `${TXN_COOKIE}=${parseCookies(tc)[TXN_COOKIE]}`);
    expect(cb.status).toBe(403);
    expect((cb.headers['set-cookie'] as unknown as string[]).join(';')).not.toMatch(/rsw_session=[^;]/);
  });

  it('rejects callback without transaction cookie', async () => {
    const app = await makeApp();
    expect((await request(app).get('/auth/callback?code=c&state=s')).status).toBe(400);
  });

  /** Signs in and returns the raw Set-Cookie headers. */
  async function signIn(app: Awaited<ReturnType<typeof makeApp>>) {
    const login = await request(app).get('/auth/login');
    const tc = (login.headers['set-cookie'] as unknown as string[])[0];
    const cb = await request(app).get('/auth/callback?code=c&state=s')
      .set('Cookie', `${TXN_COOKIE}=${parseCookies(tc)[TXN_COOKIE]}`);
    return cb.headers['set-cookie'] as unknown as string[];
  }
  const find = (cookies: string[], name: string) => cookies.find((c) => c.startsWith(`${name}=`));
  const pair = (cookie: string) => cookie.split(';')[0];

  it('ends the session after four hours, in the cookie and on the server', async () => {
    const app = await makeApp();
    const session = find(await signIn(app), SESSION_COOKIE)!;
    expect(session).toContain('Max-Age=14400');
    const get = () => request(app).get('/api/config').set('Cookie', pair(session));
    const start = Date.now();
    const clock = vi.spyOn(Date, 'now');
    try {
      clock.mockReturnValue(start + (4 * 3600 - 60) * 1000);
      expect((await get()).status).toBe(200);
      clock.mockReturnValue(start + (4 * 3600 + 1) * 1000);
      expect((await get()).status).toBe(401);
    } finally {
      clock.mockRestore();
    }
  });

  it('applies a shortened session length to existing sessions', async () => {
    const app = await makeApp();
    const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
    const old = seal({ sub: 'u1', exp }, deriveKey(SECRET, 'session'));
    const res = await request(app).get('/api/config').set('Cookie', `${SESSION_COOKIE}=${old}`);
    expect(res.status).toBe(401);
  });

  it('passes the ID token to the provider on logout and clears both cookies', async () => {
    const app = await makeApp();
    const cookies = await signIn(app);
    const idCookie = find(cookies, ID_TOKEN_COOKIE)!;
    expect(idCookie).toContain('HttpOnly');
    expect(idCookie).toContain('Path=/auth');
    expect(idCookie).not.toContain('id.token.value'); // sealed

    vi.mocked(provider.endSessionUrl).mockResolvedValueOnce('https://idp.example/end-session');
    const out = await request(app).post('/auth/logout').set('Cookie', pair(idCookie));
    expect(provider.endSessionUrl).toHaveBeenLastCalledWith('id.token.value');
    expect(out.headers.location).toBe('https://idp.example/end-session');
    const cleared = out.headers['set-cookie'] as unknown as string[];
    expect(find(cleared, SESSION_COOKIE)).toContain('Max-Age=0');
    expect(find(cleared, ID_TOKEN_COOKIE)).toContain('Max-Age=0');
  });

  it('still signs in when the ID token is too big for a cookie', async () => {
    vi.mocked(provider.exchange).mockResolvedValueOnce({ claims, idToken: 'x'.repeat(5000) });
    const cookies = await signIn(await makeApp());
    expect(find(cookies, SESSION_COOKIE)).toContain('Max-Age=14400');
    expect(find(cookies, ID_TOKEN_COOKIE)).toContain('Max-Age=0'); // also drops a previous login's token
  });

  it('signs out locally when the provider fails', async () => {
    vi.mocked(provider.endSessionUrl).mockRejectedValueOnce(new Error('down'));
    const out = await request(await makeApp()).post('/auth/logout');
    expect(out.headers.location).toBe('/auth/logged-out');
    expect(find(out.headers['set-cookie'] as unknown as string[], SESSION_COOKIE)).toContain('Max-Age=0');
  });

  it('signs out locally when the provider hangs', async () => {
    vi.mocked(provider.endSessionUrl).mockReturnValueOnce(new Promise(() => {}));
    const out = await request(await makeApp()).post('/auth/logout').timeout(4500);
    expect(out.headers.location).toBe('/auth/logged-out');
  });

  it('does not sign out on GET, or let unknown /auth paths past sign-in', async () => {
    const app = await makeApp();
    app.get('*', (_q, r) => { r.send('ui'); });
    for (const p of ['/auth/logout', '/auth/nope']) {
      const res = await request(app).get(p);
      expect(res.status, p).toBe(302);
      expect(res.headers.location).toMatch(/^\/auth\/login/);
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });
});

describe('end-session URL', () => {
  async function withIssuer(run: (p: OidcProvider) => Promise<void>) {
    const server = http.createServer((_q, r) => {
      const issuer = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
      r.setHeader('content-type', 'application/json');
      r.end(JSON.stringify({ issuer, authorization_endpoint: `${issuer}a`, token_endpoint: `${issuer}t`, end_session_endpoint: `${issuer}end` }));
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    try {
      const issuerUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
      await run(createOpenIdProvider({ ...resolveAuthConfig(baseEnv).oidc!, issuerUrl }));
    } finally {
      server.close();
    }
  }

  // Authentik 2026.5+ answers 400 to post_logout_redirect_uri without id_token_hint.
  it('asks to come back only when it can send an ID token hint', async () => {
    await withIssuer(async (p) => {
      const hinted = new URL((await p.endSessionUrl('tok'))!).searchParams;
      expect(hinted.get('id_token_hint')).toBe('tok');
      expect(hinted.get('post_logout_redirect_uri')).toBe('https://rss.example/auth/logged-out');
      const bare = new URL((await p.endSessionUrl())!).searchParams;
      expect(bare.get('client_id')).toBe('id');
      expect(bare.has('post_logout_redirect_uri')).toBe(false);
    });
  });
});
