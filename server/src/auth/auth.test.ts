import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { resolveAuthConfig, AuthConfigError } from './config.js';
import {
  deriveKey, seal, open, parseCookies, sanitizeReturnTo, SESSION_COOKIE, TXN_COOKIE,
  type SessionPayload, type TxnPayload,
} from './session.js';
import { isAllowed } from './allowlist.js';
import { createApp } from '../server.js';
import { createOidcAuth } from './oidc.js';
import type { OidcProvider } from './provider.js';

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
    exchange: vi.fn(async () => claims),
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
    vi.mocked(provider.exchange).mockResolvedValueOnce({ sub: 'u2', email: 'other@example.com' });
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
});
