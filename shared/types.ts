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
