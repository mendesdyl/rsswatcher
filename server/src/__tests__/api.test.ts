import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import os from 'os';
import path from 'path';

let dataDir: string;
let stop: () => Promise<void>;
let app: import('express').Application;

beforeAll(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rsswatcher-test-'));
  process.env.RSS_WATCHER_DATA_DIR = dataDir;
  // Import after setting the env var: config paths are resolved at module load.
  const { createServer } = await import('../server.js');
  const server = createServer();
  app = server.getApp();
  stop = () => server.stop() as Promise<void>;
});

afterAll(async () => {
  await stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe('API smoke tests', () => {
  it('GET /api/config returns the default config', async () => {
    const res = await request(app).get('/api/config');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      feeds: [],
      ntfyServerAddress: 'https://ntfy.sh',
      checkIntervalMinutes: 15,
      defaultNtfyTopic: 'rss',
    });
  });

  it('GET /api/config lists env-locked settings (none by default)', async () => {
    const res = await request(app).get('/api/config');
    expect(res.body.envLocked).toEqual([]);
  });

  it('GET /api/history includes the check log', async () => {
    const res = await request(app).get('/api/history');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.entries)).toBe(true);
    expect(Array.isArray(res.body.checks)).toBe(true);
  });

  it('POST /api/config ignores an echoed envLocked field', async () => {
    const config = { feeds: [], ntfyServerAddress: 'https://ntfy.example', checkIntervalMinutes: 5, defaultNtfyTopic: 'x', envLocked: [] };
    expect((await request(app).post('/api/config').send(config)).status).toBe(200);
    const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, 'config.json'), 'utf8'));
    expect(onDisk.envLocked).toBeUndefined();
  });

  it('GET /api/status returns an object', async () => {
    const res = await request(app).get('/api/status');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({});
  });

  it('POST /api/config persists and GET returns it', async () => {
    const config = { feeds: [], ntfyServerAddress: 'https://ntfy.example', checkIntervalMinutes: 5, defaultNtfyTopic: 'x' };
    const post = await request(app).post('/api/config').send(config);
    expect(post.status).toBe(200);
    const get = await request(app).get('/api/config');
    expect(get.body).toMatchObject(config);
    expect(get.body.ntfyAuth).toEqual({ type: 'none', username: '', secretSet: false, fromEnv: false });
    const onDisk = JSON.parse(fs.readFileSync(path.join(dataDir, 'config.json'), 'utf8'));
    expect(onDisk).toMatchObject(config);
  });
});
