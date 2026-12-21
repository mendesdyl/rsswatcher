import { Anchor, Button, Group, Paper, Stack, Text, Title, Tooltip, UnstyledButton } from '@mantine/core';
import { IconHistory } from '@tabler/icons-react';
import { FeedConfig } from 'shared/types';
import { FeedStatus as FeedStatusType } from '../types';
import { feedName, fullDate, plural, prettyUrl, timeAgo } from '../format';
import { useEffect, useState } from 'react';

interface FeedStatusProps {
  status: Record<string, FeedStatusType>;
  feeds?: FeedConfig[];
  checkIntervalMinutes?: number;
  onShowHistory?: (url: string) => void;
  onAddFeed?: () => void;
}

type DotState = 'ok' | 'error' | 'checking' | 'never';

function stateOf(s: FeedStatusType | undefined): DotState {
  if (!s) return 'never';
  if (s.isChecking) return 'checking';
  if (s.error) return 'error';
  return new Date(s.lastCheck).getTime() > 0 ? 'ok' : 'never';
}

const STATE_LABEL: Record<DotState, string> = {
  ok: 'Healthy',
  error: 'Last check failed',
  checking: 'Checking now',
  never: 'Not checked yet',
};

/** Re-renders every 30 s so relative times stay fresh. */
function useNow(ms = 30_000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function FeedStatus({ status, feeds, checkIntervalMinutes, onShowHistory, onAddFeed }: FeedStatusProps) {
  const now = useNow();
  // Configured feeds in order; fall back to whatever the server reports.
  const urls = feeds && feeds.length > 0 ? feeds.map((f) => f.url) : Object.keys(status);
  const titles = new Map((feeds ?? []).map((f) => [f.url, f.title]));
  const errors = urls.filter((u) => stateOf(status[u]) === 'error').length;

  const summary = urls.length === 0
    ? 'No feeds to watch yet.'
    : errors > 0
      ? `${plural(errors, 'feed')} failed on the last check.`
      : `${urls.length === 1 ? 'The feed is' : `All ${urls.length} feeds are`} healthy.`;

  return (
    <div>
      <Group justify="space-between" align="flex-end" mb="lg">
        <div>
          <Title order={2} fz={26}>Status</Title>
          <Text c={errors > 0 ? 'red' : 'dimmed'} size="sm" mt={4}>
            {summary}
            {urls.length > 0 && checkIntervalMinutes ? ` Feeds are checked every ${plural(checkIntervalMinutes, 'minute')}.` : ''}
          </Text>
        </div>
      </Group>

      {urls.length === 0 ? (
        <Paper className="rw-surface" p={40} style={{ borderStyle: 'dashed' }}>
          <Stack align="center" gap="xs">
            <Text fw={600}>Nothing to check</Text>
            <Text c="dimmed" size="sm">Add a feed and its status shows up here.</Text>
            {onAddFeed && <Button mt="xs" variant="default" onClick={onAddFeed}>Go to feeds</Button>}
          </Stack>
        </Paper>
      ) : (
        <Paper className="rw-surface" style={{ overflow: 'hidden' }}>
          {urls.map((url, i) => {
            const s = status[url];
            const state = stateOf(s);
            return (
              <Group
                key={url}
                wrap="nowrap"
                gap="md"
                px="md"
                py={12}
                style={{ borderTop: i === 0 ? undefined : '1px solid var(--rw-border)' }}
              >
                <Tooltip label={STATE_LABEL[state]}>
                  <span className="rw-dot" data-state={state} role="img" aria-label={STATE_LABEL[state]} />
                </Tooltip>
                <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
                  <Text fw={600} size="sm" truncate>{feedName(url, titles.get(url), s?.feedTitle)}</Text>
                  <Anchor href={url} target="_blank" rel="noopener noreferrer" size="xs" c="dimmed" truncate>
                    {prettyUrl(url)}
                  </Anchor>
                  {s?.error && <Text size="xs" c="red" lineClamp={2}>{s.error}</Text>}
                </Stack>
                <Tooltip label={s && state !== 'never' ? fullDate(s.lastCheck) : 'Runs on the next scheduled check, or press Check now'}>
                  <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                    {state === 'checking' ? 'Checking…' : state === 'never' ? 'Not checked yet' : `Checked ${timeAgo(s!.lastCheck, now)}`}
                  </Text>
                </Tooltip>
                {onShowHistory && (
                  <Tooltip label="Show this feed's history">
                    <UnstyledButton onClick={() => onShowHistory(url)} aria-label="Show this feed's history" c="dimmed" style={{ display: 'flex' }}>
                      <IconHistory size={18} stroke={1.7} />
                    </UnstyledButton>
                  </Tooltip>
                )}
              </Group>
            );
          })}
        </Paper>
      )}
    </div>
  );
}
