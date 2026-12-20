import fetch from 'node-fetch';
import { normalizeServerAddress, tagKeywords } from './feedLogic.js';
import { FeedConfig, FeedItem, NtfyPriority } from './types.js';

export interface NtfyAction {
  action: 'view';
  label: string;
  url: string;
}

export interface NtfyPayload {
  topic: string;
  message: string;
  title: string;
  priority: number;
  tags?: string[];
  actions?: NtfyAction[];
}

const PRIORITY_MAP: Record<NtfyPriority, number> = {
  min: 1,
  low: 2,
  default: 3,
  high: 4,
  urgent: 5,
};

export function buildNtfyPayload(
  item: FeedItem,
  feed: FeedConfig,
  defaultTopic: string,
  matchedKeywords: string[]
): NtfyPayload {
  const settings = feed.notificationSettings;
  const title = settings.usePostTitle ? item.title : (settings.customTitle || '');

  let message = settings.usePostDescription ? item.description : (settings.customDescription || '');
  if (settings.appendLink && item.link) {
    message = `${message}\n\n${item.link}`;
  }

  const payload: NtfyPayload = {
    topic: settings.ntfyTopic || defaultTopic,
    message,
    title,
    priority: PRIORITY_MAP[settings.priority] ?? 3,
  };

  const tags = tagKeywords(matchedKeywords);
  if (settings.includeKeywordTags && tags.length > 0) {
    payload.tags = tags;
  }

  if (settings.includeOpenAction && item.link) {
    payload.actions = [{ action: 'view', label: 'Open', url: item.link }];
  }

  return payload;
}

export function ntfyPublishUrl(serverAddress: string): string {
  return normalizeServerAddress(serverAddress) + '/';
}

export async function publishToNtfy(
  serverAddress: string,
  payload: NtfyPayload,
  authHeader?: string
): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authHeader) headers['Authorization'] = authHeader;
  const response = await fetch(ntfyPublishUrl(serverAddress), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`ntfy responded with HTTP ${response.status}`);
  }
}
