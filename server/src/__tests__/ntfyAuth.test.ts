import { describe, it, expect, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { readEnvSecret } from '../env.js';
import { buildAuthHeader, resolveCredentials, toAuthView, applyAuthUpdate } from '../ntfyAuth.js';
import { readSecrets, writeSecrets } from '../secrets.js';
import { writeFileAtomic } from '../atomicWrite.js';

const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rsswatcher-'));
  dirs.push(d);
  return d;
};
afterEach(() => {
  while (dirs.length) fs.rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('buildAuthHeader', () => {
  it('builds bearer', () => {
    expect(buildAuthHeader({ type: 'token', username: '', secret: 'tk_abc', fromEnv: false })).toBe('Bearer tk_abc');
  });
  it('builds basic (matches ntfy docs example)', () => {
    expect(buildAuthHeader({ type: 'basic', username: 'testuser', secret: 'fakepassword', fromEnv: false })).toBe(
      'Basic dGVzdHVzZXI6ZmFrZXBhc3N3b3Jk'
    );
  });
  it('returns undefined for none or missing secret', () => {
    expect(buildAuthHeader({ type: 'none', username: '', secret: 'x', fromEnv: false })).toBeUndefined();
    expect(buildAuthHeader({ type: 'token', username: '', secret: '', fromEnv: false })).toBeUndefined();
    expect(buildAuthHeader({ type: 'basic', username: '', secret: 'x', fromEnv: false })).toBeUndefined();
  });
});

describe('readEnvSecret', () => {
  it('reads direct and file variants, trimming trailing newline', () => {
    const f = path.join(tmp(), 's');
    fs.writeFileSync(f, 'filesecret\n');
    expect(readEnvSecret('X', { X: 'direct' })).toBe('direct');
    expect(readEnvSecret('X', { X_FILE: f })).toBe('filesecret');
    expect(readEnvSecret('X', {})).toBeUndefined();
  });
  it('errors when both are set', () => {
    expect(() => readEnvSecret('X', { X: 'a', X_FILE: '/nope' })).toThrow(/Both X and X_FILE/);
  });
  it('errors clearly on unreadable file', () => {
    expect(() => readEnvSecret('X', { X_FILE: '/nonexistent/file' })).toThrow(/X_FILE/);
  });
});

describe('resolveCredentials', () => {
  const stored = { type: 'basic' as const, username: 'stored' };
  it('uses stored settings and secrets', () => {
    const c = resolveCredentials(stored, { ntfySecret: 'pw' }, {});
    expect(c).toEqual({ type: 'basic', username: 'stored', secret: 'pw', fromEnv: false });
  });
  it('env token wins over everything', () => {
    const c = resolveCredentials(stored, { ntfySecret: 'pw' }, { RSS_WATCHER_NTFY_TOKEN: 'tk' });
    expect(c).toMatchObject({ type: 'token', secret: 'tk', fromEnv: true });
  });
  it('env password and username win, supporting _FILE', () => {
    const f = path.join(tmp(), 'pw');
    fs.writeFileSync(f, 'envpw\n');
    const c = resolveCredentials(stored, { ntfySecret: 'pw' }, { RSS_WATCHER_NTFY_USERNAME: 'envuser', RSS_WATCHER_NTFY_PASSWORD_FILE: f });
    expect(c).toEqual({ type: 'basic', username: 'envuser', secret: 'envpw', fromEnv: true });
  });
});

describe('redaction and updates', () => {
  it('GET view never contains the secret', () => {
    const view = toAuthView({ type: 'token', username: '', secret: 'supersecret', fromEnv: false });
    expect(view).toEqual({ type: 'token', username: '', secretSet: true, fromEnv: false });
    expect(JSON.stringify(view)).not.toContain('supersecret');
  });
  it('absent secret keeps, empty+none clears, fromEnv ignores', () => {
    expect(applyAuthUpdate({ type: 'token' }, undefined, false)).toEqual({ settings: { type: 'token' }, secret: undefined });
    expect(applyAuthUpdate({ type: 'none', secret: '' }, undefined, false)).toEqual({ settings: { type: 'none' }, secret: '' });
    expect(applyAuthUpdate({ type: 'token', secret: 'x' }, undefined, true)).toBeNull();
  });
});

describe('secrets file', () => {
  it('is written with mode 0600 and round-trips', async () => {
    const d = tmp();
    await writeSecrets(d, { ntfySecret: 's3' });
    expect(fs.statSync(path.join(d, 'secrets.json')).mode & 0o777).toBe(0o600);
    expect(readSecrets(d)).toEqual({ ntfySecret: 's3' });
  });
  it('writes atomically: no temp files left, overwrite keeps mode', async () => {
    const d = tmp();
    await writeSecrets(d, { ntfySecret: 'a' });
    await writeSecrets(d, { ntfySecret: 'b' });
    expect(fs.readdirSync(d)).toEqual(['secrets.json']);
    expect(fs.statSync(path.join(d, 'secrets.json')).mode & 0o777).toBe(0o600);
    expect(readSecrets(d).ntfySecret).toBe('b');
  });
  it('cleans up temp file on failure', async () => {
    const d = tmp();
    fs.mkdirSync(path.join(d, 'target')); // rename file onto a directory fails
    await expect(writeFileAtomic(path.join(d, 'target'), 'x')).rejects.toThrow();
    expect(fs.readdirSync(d)).toEqual(['target']);
  });
});
