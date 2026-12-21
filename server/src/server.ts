import express from 'express';
import cors from 'cors';
import { ConfigManager } from './config.js';
import { FeedMonitor } from './feedMonitor.js';
import { validateAppConfig } from './configValidation.js';
import { AppConfig } from './types.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { Socket } from 'net';
import { applyAuthUpdate, resolveCredentials, toAuthView } from './ntfyAuth.js';
import {
  createBasicAuthMiddleware,
  loadBasicAuthConfig,
  parseCorsOrigins,
  resolveAccessMode,
} from './auth/basicAuth.js';
import { resolveAuthConfig } from './auth/config.js';
import { createOidcAuth } from './auth/oidc.js';
import type { OidcProvider } from './auth/provider.js';

type Env = Record<string, string | undefined>;

export interface AppDeps {
  configManager: ConfigManager;
  feedMonitor: FeedMonitor;
  /** Test seam: inject an OIDC provider instead of discovering one from the issuer. */
  oidcProvider?: OidcProvider;
}

/**
 * Build the Express app (middleware + API routes) without listening or serving
 * static files, so it can be tested with supertest. Throws on unsafe auth/CORS config.
 * Access Mode auth is installed before any route except /healthz, and the Server
 * class adds the static/Vite UI after this, so the UI is protected too.
 */
export function createApp(deps: AppDeps, env: Env = process.env): express.Application {
  const { configManager, feedMonitor } = deps;
  const app = express();
  const mode = resolveAccessMode(env); // throws if basic auth and OIDC are both configured
  const authConfig = resolveAuthConfig(env);
  if (authConfig.trustProxy !== undefined) app.set('trust proxy', authConfig.trustProxy);

  // Unauthenticated health check: GET only, exact path, no info disclosed.
  app.get('/healthz', (_req, res) => {
    res.json({ ok: true });
  });

  // No open CORS: the UI is served same-origin. Opt-in exact origins only.
  const corsOrigins = parseCorsOrigins(env.RSS_WATCHER_CORS_ORIGINS);
  if (corsOrigins.length > 0) {
    app.use(cors({ origin: corsOrigins }));
  }

  if (mode === 'basic') {
    const config = loadBasicAuthConfig(env);
    if (config.password) {
      console.warn(
        'WARNING: RSS_WATCHER_BASIC_AUTH_PASSWORD is a plaintext password. Prefer RSS_WATCHER_BASIC_AUTH_PASSWORD_HASH (bcrypt).'
      );
    }
    app.use(createBasicAuthMiddleware(config));
  }
  if (mode === 'oidc' && authConfig.oidc) {
    const auth = createOidcAuth(authConfig.oidc, deps.oidcProvider);
    app.use(auth.router);
    app.use(auth.middleware);
  } else {
    app.get('/api/auth/me', (_req, res) => {
      res.json({ mode });
    });
  }

  app.use(express.json());
  registerApiRoutes(app, configManager, feedMonitor);
  return app;
}

function registerApiRoutes(app: express.Application, configManager: ConfigManager, feedMonitor: FeedMonitor) {
  // Get current configuration
  app.get('/api/config', (_req, res) => {
    try {
      const config = configManager.getConfig();
      const creds = resolveCredentials(config.ntfyAuth, configManager.getSecrets());
      res.json({ ...config, ntfyAuth: toAuthView(creds), envLocked: configManager.getEnvLocked() });
    } catch (error) {
      console.error('Failed to get configuration:', error);
      res.status(500).json({ error: 'Failed to get configuration' });
    }
  });

  // Get feed history
  app.get('/api/history', (_req, res) => {
    try {
      const history = {
        entries: feedMonitor.getPostHistoryEntries(),
        maxEntries: 1000,
        checks: feedMonitor.getCheckEvents()
      };
      res.json(history);
    } catch (error) {
      console.error('Failed to get history:', error);
      res.status(500).json({ error: 'Failed to get history' });
    }
  });

  // Update configuration
  app.post('/api/config', async (req, res) => {
    const errors = validateAppConfig(req.body);
    if (errors.length > 0) {
      res.status(400).json({ error: `Invalid configuration: ${errors.join('; ')}`, details: errors });
      return;
    }
    try {
      // envLocked is response-only; drop it if a client echoes it back.
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { ntfyAuth: authUpdate, envLocked: _envLocked, ...rest } = req.body;
      const current = configManager.getConfig();
      const creds = resolveCredentials(current.ntfyAuth, configManager.getSecrets());
      const authResult = applyAuthUpdate(authUpdate, current.ntfyAuth, creds.fromEnv);
      const newConfig: AppConfig = {
        ...rest,
        ntfyAuth: authResult ? authResult.settings : current.ntfyAuth,
      };
      if (authResult) await configManager.updateSecret(authResult.secret);
      await configManager.updateConfig(newConfig);
      feedMonitor.updateConfig();
      res.json({ success: true });
    } catch (error) {
      console.error('Failed to update configuration:', error);
      res.status(500).json({ error: 'Failed to update configuration' });
    }
  });

  // Get feed status
  app.get('/api/status', (_req, res) => {
    try {
      const status = feedMonitor.getStatus();
      res.json(status);
    } catch (error) {
      console.error('Failed to get status:', error);
      res.status(500).json({ error: 'Failed to get status' });
    }
  });

  // Force check feeds
  app.post('/api/check', async (_req, res) => {
    try {
      await feedMonitor.checkFeeds();
      res.json({ success: true });
    } catch (error) {
      console.error('Failed to check feeds:', error);
      res.status(500).json({ error: 'Failed to check feeds' });
    }
  });

  // Send test notification
  app.post('/api/test-notification', async (req, res) => {
    try {
      await feedMonitor.sendTestNotification(req.body.topic);
      res.json({ success: true });
    } catch (error) {
      console.error('Failed to send test notification:', error instanceof Error ? error.message : error);
      res.status(502).json({ error: 'ntfy did not accept the test notification. Check the server address, topic and credentials.' });
    }
  });
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class Server {
  private app: express.Application;
  private configManager: ConfigManager;
  private feedMonitor: FeedMonitor;
  private server?: ReturnType<typeof express.application.listen>;
  private connections: Set<Socket> = new Set();

  constructor() {
    this.configManager = new ConfigManager();
    this.feedMonitor = new FeedMonitor(this.configManager);
    this.app = createApp({ configManager: this.configManager, feedMonitor: this.feedMonitor });
  }

  /** The Express app, usable without listening (e.g. with supertest). */
  public getApp(): express.Application {
    return this.app;
  }

  private async setupVite() {
    if (process.env.NODE_ENV === 'development') {
      // In development, integrate Vite's dev middleware
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
        root: path.resolve(__dirname, '../../client'),
      });

      this.app.use(vite.middlewares);
    } else {
      // In production, serve the built files from dist/client
      const clientDist = path.resolve(__dirname, '../client');
      this.app.use(express.static(clientDist));
      this.app.get('*', (_req, res) => {
        res.sendFile(path.resolve(clientDist, 'index.html'));
      });
    }
  }

  public async start(port: number = 3000) {
    await this.setupVite();
    this.server = this.app.listen(port, () => {
      console.log(`
╔═══════════════════════════════════════════╗
║  RSS Watcher                              ║
╚═══════════════════════════════════════════╝
🚀 Server is running on port ${port}
📡 Mode: ${process.env.NODE_ENV || 'production'}

Monitoring your feeds! 📰
`);
    });

    // Track all connections
    this.server.on('connection', (conn) => {
      this.connections.add(conn);
      conn.on('close', () => this.connections.delete(conn));
    });
  }

  public async stop() {
    console.log('Stopping feed monitor...');
    this.feedMonitor.stop();
    
    if (this.server) {
      console.log('Closing HTTP server...');
      for (const conn of this.connections) {
        conn.destroy();
      }

      return new Promise<void>((resolve, reject) => {
        this.server!.close((err) => {
          if (err) {
            console.error('Error while closing HTTP server:', err);
            reject(err);
          } else {
            resolve();
          }
        });
      });
    }
  }
} 

/** Creates the server (app + feed monitor) without listening on a port. */
export function createServer(): Server {
  return new Server();
}
