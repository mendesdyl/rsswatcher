import Parser from 'rss-parser';
import { FeedConfig, NotificationSettings, NtfyPriority, NtfyAuthSettings, ItemOutcome, CheckEvent, FeedStatus } from 'shared/types.js';

export { FeedConfig, NotificationSettings, NtfyPriority, NtfyAuthSettings, ItemOutcome, CheckEvent, FeedStatus };

export interface RssItemCustomFields {
  'dc:content'?: string;
  'content:encoded'?: string;
}

export interface RssItem extends Parser.Item {
  guid?: string;
  'dc:content'?: string;
  'content:encoded'?: string;
}

export interface FeedItem {
  title: string;
  link: string;
  description: string;
  content: string;
  summary: string;
  contentSnippet: string;
  pubDate: string;
}


export interface FeedHistory {
  entries: FeedHistoryEntry[];
  maxEntries: number;
  checks?: CheckEvent[];
}

export interface FeedHistoryEntry extends FeedItem {
  feedUrl: string;
  checkedAt: string;
  notificationSent: boolean;
  matchedKeywords: string[];
  outcome?: ItemOutcome;
}

export interface AppConfig {
  feeds: FeedConfig[];
  ntfyServerAddress: string;
  checkIntervalMinutes: number;
  defaultNtfyTopic: string;
  ntfyAuth?: NtfyAuthSettings;
}

export interface PostHistory {
    [postGuid: string]: {
        feedUrl: string;
        checkedAt: string;  // ISO string timestamp
        title: string;
        link: string;
        matchedKeywords: string[];
        notificationSent: boolean;
        /** Absent on entries written before outcomes were recorded. */
        outcome?: ItemOutcome;
    };
} 