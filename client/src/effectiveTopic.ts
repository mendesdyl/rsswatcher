import type { FeedConfig } from 'shared/types';

/** The topic a feed's notifications go to: its own topic if set, else the Default Topic. */
export function effectiveTopic(
  feed: Pick<FeedConfig, 'notificationSettings'> | { notificationSettings?: { ntfyTopic?: string } },
  defaultTopic: string
): string {
  const own = feed.notificationSettings?.ntfyTopic?.trim();
  return own || defaultTopic;
}
