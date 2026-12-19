import express from 'express';
import cors from 'cors';
import { ConfigManager } from './config.js';
import { FeedMonitor } from './feedMonitor.js';
import { AppConfig } from './types.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { Socket } from 'net';
import { resolveAuthConfig, type AuthConfig } from './auth/config.js';
import { createOidcAuth } from './auth/oidc.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Builds the Express app (auth + API routes) without listening. */
export function createApp(
  configManager: Pick<ConfigManager, 'getConfig' | 'updateConfig'>,
  feedMonitor: Pick<FeedMonitor, 'getPostHistoryEntries' | 'updateConfig' | 'getStatus' | 'checkFeeds' | 'sendTestNotification'>,
  authConfig: AuthConfig = { mode: 'open' }
): express.Application {
  const app = express();
  if (authConfig.trustProxy !== undefined) app.set('trust proxy', authConfig.trustProxy);
  app.use(express.json());
  app.use(cors());

  if (authConfig.mode === 'oidc' && authConfig.oidc) {
    const auth = createOidcAuth(authConfig.oidc);
    app.use(auth.router);
    app.use(auth.middleware);
  } else {
    app.get('/api/auth/me', (_req, res) => {
      res.json({ mode: 'open' });
    });
  }

    // Get current configuration
    app.get('/api/config', (_req, res) => {
      try {
        const config = configManager.getConfig();
        res.json(config);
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
          maxEntries: 1000
        };
        res.json(history);
      } catch (error) {
        console.error('Failed to get history:', error);
        res.status(500).json({ error: 'Failed to get history' });
      }
    });

    // Update configuration
    app.post('/api/config', async (req, res) => {
      try {
        const newConfig: AppConfig = req.body;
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
        console.error('Failed to send test notification:', error);
        res.status(500).json({ error: 'Failed to send test notification' });
      }
    });

  return app;
}

export class Server {
  private app: express.Application;
  private authConfig: AuthConfig;
  private configManager: ConfigManager;
  private feedMonitor: FeedMonitor;
  private server?: ReturnType<typeof express.application.listen>;
  private connections: Set<Socket> = new Set();

  constructor() {
    // Resolve Access Mode first so unsafe configurations refuse to start.
    this.authConfig = resolveAuthConfig();
    this.configManager = new ConfigManager();
    this.feedMonitor = new FeedMonitor(this.configManager);
    this.app = createApp(this.configManager, this.feedMonitor, this.authConfig);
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