export type NtfyPriority = 'urgent' | 'high' | 'default' | 'low' | 'min';

export interface NotificationSettings {
  usePostTitle: boolean;
  customTitle?: string;
  usePostDescription: boolean;
  customDescription?: string;
  appendLink: boolean;
  priority: NtfyPriority;
  includeKeywordTags: boolean;
  includeOpenAction: boolean;
  ntfyTopic?: string;
}

export interface FeedConfig {
  url: string;
  /** Optional display name. Falls back to the feed's own title, then the URL. */
  title?: string;
  keywords: string[];
  notificationSettings: NotificationSettings;
} 

export type NtfyAuthType = 'none' | 'token' | 'basic';

/** Stored in config.json. The secret itself lives in secrets.json. */
export interface NtfyAuthSettings {
  type: NtfyAuthType;
  username?: string;
}

/** Returned by GET /api/config. Never contains the secret. */
export interface NtfyAuthView {
  type: NtfyAuthType;
  username: string;
  secretSet: boolean;
  fromEnv: boolean;
}

/** Accepted by POST /api/config. `secret` is write-only. */
export interface NtfyAuthUpdate {
  type: NtfyAuthType;
  username?: string;
  secret?: string;
}

/** Settings that an environment variable can set. When set there, the UI shows them read-only. */
export type EnvLockableSetting = 'ntfyServerAddress' | 'defaultNtfyTopic' | 'checkIntervalMinutes';

/** What happened to an Item the first time it was Seen. */
export type ItemOutcome = 'sent' | 'failed' | 'unmatched' | 'baseline';

/**
 * One line of the check log. Consecutive checks of the same feed with the same
 * result are merged into one event: `count` says how many checks it stands for.
 */
export interface CheckEvent {
  feedUrl: string;
  firstAt: string;
  lastAt: string;
  count: number;
  /** Items not Seen before this check. */
  newItems: number;
  sent: number;
  failed: number;
  baseline?: boolean;
  error?: string;
}

export interface FeedStatus {
  lastCheck: string;
  isChecking: boolean;
  error?: string;
  /** The feed's own title from its last successful fetch. */
  feedTitle?: string;
}
