import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { createApp } from '../server.js';
import { readEnvSecret } from '../env.js';
import { resolveAccessMode } from './basicAuth.js';

const deps = {
  configManager: { getConfig: () => ({ feeds: [] }), getSecrets: () => ({}), getEnvLocked: () => [] },
  feedMonitor: {},
} as never;

const basic = (u: string, p: string) => 'Basic ' + Buffer.from(`${u}:${p}`).toString('base64');

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe('open mode', () => {
  it('allows access without credentials', async () => {
    const app = createApp(deps, {});
    expect((await request(app).get('/api/config')).status).toBe(200);
  });
});

describe('basic auth (plain password)', () => {
  const env = { RSS_WATCHER_BASIC_AUTH_USER: 'alice', RSS_WATCHER_BASIC_AUTH_PASSWORD: 's3cret' };

  it('401 without credentials, with challenge header', async () => {
    const res = await request(createApp(deps, env)).get('/api/config');
    expect(res.status).toBe(401);
    expect(res.headers['www-authenticate']).toBe('Basic realm="RSS Watcher", charset="UTF-8"');
  });

  it('200 with correct credentials', async () => {
    const res = await request(createApp(deps, env)).get('/api/config').set('Authorization', basic('alice', 's3cret'));
    expect(res.status).toBe(200);
  });

  it('401 on wrong user or password', async () => {
    const app = createApp(deps, env);
    expect((await request(app).get('/api/config').set('Authorization', basic('bob', 's3cret'))).status).toBe(401);
    expect((await request(app).get('/api/config').set('Authorization', basic('alice', 'nope'))).status).toBe(401);
  });

  it('warns about plaintext password at startup', () => {
    createApp(deps, env);
    expect(console.warn).toHaveBeenCalled();
  });

  it('429 after 10 failures', async () => {
    const app = createApp(deps, env);
    for (let i = 0; i < 10; i++) {
      expect((await request(app).get('/api/config').set('Authorization', basic('alice', 'bad'))).status).toBe(401);
    }
    const res = await request(app).get('/api/config').set('Authorization', basic('alice', 's3cret'));
    expect(res.status).toBe(429);
  });

  it('does not log credentials', async () => {
    await request(createApp(deps, env)).get('/api/config').set('Authorization', basic('alice', 'hunter2'));
    const logged = JSON.stringify((console.warn as unknown as { mock: { calls: unknown[] } }).mock.calls);
    expect(logged).not.toContain('hunter2');
  });
});

describe('basic auth (bcrypt hash)', () => {
  const env = {
    RSS_WATCHER_BASIC_AUTH_USER: 'alice',
    RSS_WATCHER_BASIC_AUTH_PASSWORD_HASH: bcrypt.hashSync('s3cret', 4),
  };
  it('accepts correct password, rejects wrong', async () => {
    const app = createApp(deps, env);
    expect((await request(app).get('/api/config').set('Authorization', basic('alice', 's3cret'))).status).toBe(200);
    expect((await request(app).get('/api/config').set('Authorization', basic('alice', 'wrong'))).status).toBe(401);
  });
});

describe('/healthz', () => {
  const env = { RSS_WATCHER_BASIC_AUTH_USER: 'alice', RSS_WATCHER_BASIC_AUTH_PASSWORD: 's3cret' };
  it('is unauthenticated and returns only {ok:true}', async () => {
    const res = await request(createApp(deps, env)).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
  it('is exact-path and GET only', async () => {
    const app = createApp(deps, env);
    expect((await request(app).get('/healthz/x')).status).toBe(401);
    expect((await request(app).get('/healthz2')).status).toBe(401);
    expect((await request(app).post('/healthz')).status).toBe(401);
  });
});

describe('startup refusals', () => {
  const U = 'RSS_WATCHER_BASIC_AUTH_USER';
  const P = 'RSS_WATCHER_BASIC_AUTH_PASSWORD';
  const H = 'RSS_WATCHER_BASIC_AUTH_PASSWORD_HASH';
  it.each([
    ['empty password', { [U]: 'a', [P]: '' }],
    ['user without password', { [U]: 'a' }],
    ['password without user', { [P]: 'x' }],
    ['password and hash', { [U]: 'a', [P]: 'x', [H]: bcrypt.hashSync('x', 4) }],
    ['invalid hash', { [U]: 'a', [H]: 'notahash' }],
  ])('refuses: %s', (_n, env) => {
    expect(() => createApp(deps, env)).toThrow();
  });

  it('resolveAccessMode', () => {
    expect(resolveAccessMode({})).toBe('open');
    expect(resolveAccessMode({ [U]: 'a', [P]: 'b' })).toBe('basic');
  });
});

describe('CORS', () => {
  it('sends no CORS headers by default', async () => {
    const res = await request(createApp(deps, {})).get('/api/config').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
  it('allows only listed origins', async () => {
    const app = createApp(deps, { RSS_WATCHER_CORS_ORIGINS: 'https://a.example, https://b.example' });
    const ok = await request(app).get('/api/config').set('Origin', 'https://b.example');
    expect(ok.headers['access-control-allow-origin']).toBe('https://b.example');
    const bad = await request(app).get('/api/config').set('Origin', 'https://evil.example');
    expect(bad.headers['access-control-allow-origin']).not.toBe('https://evil.example');
  });
  it('rejects wildcard at startup', () => {
    expect(() => createApp(deps, { RSS_WATCHER_CORS_ORIGINS: '*' })).toThrow(/wildcard/);
  });
});

describe('readEnvSecret', () => {
  it('reads from _FILE and trims trailing newline; errors if both set', () => {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rw-')), 's');
    fs.writeFileSync(f, 'pw\n');
    expect(readEnvSecret('X', { X_FILE: f })).toBe('pw');
    expect(readEnvSecret('X', { X: 'v' })).toBe('v');
    expect(readEnvSecret('X', {})).toBeUndefined();
    expect(() => readEnvSecret('X', { X: 'v', X_FILE: f })).toThrow();
  });
});

describe('access mode selection', () => {
  const oidcEnv = {
    RSS_WATCHER_OIDC_ISSUER_URL: 'https://idp.example',
    RSS_WATCHER_OIDC_CLIENT_ID: 'id',
    RSS_WATCHER_OIDC_CLIENT_SECRET: 'secret',
    RSS_WATCHER_OIDC_PUBLIC_URL: 'https://rss.example',
    RSS_WATCHER_OIDC_ALLOWED_EMAILS: 'me@example.com',
    RSS_WATCHER_SESSION_SECRET: 'x'.repeat(40),
  };

  it('resolves open, basic and oidc', () => {
    expect(resolveAccessMode({})).toBe('open');
    expect(resolveAccessMode({ RSS_WATCHER_BASIC_AUTH_USER: 'a' })).toBe('basic');
    expect(resolveAccessMode(oidcEnv)).toBe('oidc');
  });

  it('refuses to start when both basic auth and OIDC are configured', () => {
    const env = { ...oidcEnv, RSS_WATCHER_BASIC_AUTH_USER: 'a', RSS_WATCHER_BASIC_AUTH_PASSWORD: 'p' };
    expect(() => createApp(deps, env)).toThrow(/exactly one Access Mode/);
  });

  it('keeps /healthz unauthenticated in basic mode and reports the mode on /api/auth/me', async () => {
    const env = { RSS_WATCHER_BASIC_AUTH_USER: 'a', RSS_WATCHER_BASIC_AUTH_PASSWORD: 'p' };
    const app = createApp(deps, env);
    expect((await request(app).get('/healthz')).body).toEqual({ ok: true });
    const me = await request(app).get('/api/auth/me').set('Authorization', basic('a', 'p'));
    expect(me.body).toEqual({ mode: 'basic' });
  });
});
