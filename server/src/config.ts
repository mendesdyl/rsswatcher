import fs from 'fs';
import path from 'path';
import { AppConfig } from './types.js';
import { DEFAULT_DATA_DIR } from './constants.js';
import { writeFileAtomic } from './atomicWrite.js';
import { readSecrets, writeSecrets, Secrets } from './secrets.js';
import { EnvOverrides, applyEnvOverrides, keepStoredLockedValues, readEnvOverrides } from './envOverrides.js';

export const DATA_DIR = process.env.RSS_WATCHER_DATA_DIR || DEFAULT_DATA_DIR;
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

const DEFAULT_CONFIG: AppConfig = {
  feeds: [],
  ntfyServerAddress: 'https://ntfy.sh',
  checkIntervalMinutes: 15,
  defaultNtfyTopic: 'rss',
};

export class ConfigManager {
  /** As stored in config.json, without environment overrides. */
  private config: AppConfig;
  private readonly envOverrides: EnvOverrides;

  constructor(env: Record<string, string | undefined> = process.env) {
    this.envOverrides = readEnvOverrides(env);
    // Ensure data directory exists
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    this.config = this.loadConfig();
  }

  private loadConfig(): AppConfig {
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const data = fs.readFileSync(CONFIG_FILE, 'utf8');
        return JSON.parse(data);
      }
      return DEFAULT_CONFIG;
    } catch (error) {
      console.error('Error loading config:', error);
      return DEFAULT_CONFIG;
    }
  }

  /** The config in effect: stored values with environment overrides applied. */
  public getConfig(): AppConfig {
    return applyEnvOverrides(this.config, this.envOverrides);
  }

  /** Settings fixed by environment variables (shown read-only in the UI). */
  public getEnvLocked() {
    return [...this.envOverrides.locked];
  }

  public getSecrets(): Secrets {
    return readSecrets(DATA_DIR);
  }

  /** secret: undefined = keep, '' = clear, otherwise replace. */
  public async updateSecret(secret: string | undefined): Promise<void> {
    if (secret === undefined) return;
    try {
      await writeSecrets(DATA_DIR, secret === '' ? {} : { ntfySecret: secret });
    } catch {
      throw new Error('Failed to save credentials');
    }
  }

  public async updateConfig(incoming: AppConfig): Promise<void> {
    const newConfig = keepStoredLockedValues(incoming, this.config, this.envOverrides);
    this.config = newConfig;
    try {
      await writeFileAtomic(CONFIG_FILE, JSON.stringify(newConfig, null, 2));
    } catch (error) {
      console.error('Error saving config:', error);
      throw new Error('Failed to save configuration');
    }
  }
} 