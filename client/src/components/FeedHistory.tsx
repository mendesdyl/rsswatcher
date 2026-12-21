import { useEffect, useMemo, useState } from 'react';
import { Anchor, Badge, Button, CloseButton, Group, Paper, SegmentedControl, Select, Stack, Text, TextInput, Title, Tooltip } from '@mantine/core';
import { IconAlertCircle, IconRefresh, IconSearch } from '@tabler/icons-react';
import type { CheckEvent, FeedConfig, ItemOutcome } from '../../../shared/types';
import type { FeedStatus } from '../types';
import { buildHistoryRows, countTooltip, HistoryItem, HistoryRow, HistoryView } from '../historyRows';
import { clockTime, dayLabel, feedName, fullDate, prettyUrl } from '../format';

interface FeedHistoryProps {
  feeds?: FeedConfig[];
  status?: Record<string, FeedStatus>;
  /** Feed URL to show, or null for all feeds. Controlled so other tabs can open a feed's history. */
  feedFilter?: string | null;
  onFeedFilterChange?: (url: string | null) => void;
}

const PAGE = 150;

const VIEW_HINT: Record<HistoryView, string> = {
  notifications: 'Notifications sent to ntfy, and any that failed to send.',
  activity: 'Notifications plus every feed check. Repeated checks with the same result share one line.',
  everything: 'Every item seen, including items that matched no keywords and items seen on a feed’s first check.',
};

const OUTCOME_BADGE: Record<ItemOutcome, { label: string; color: string; variant: string; hint: string }> = {
  sent: { label: 'Sent', color: 'beacon', variant: 'light', hint: 'Sent to ntfy' },
  failed: { label: 'Failed', color: 'red', variant: 'light', hint: 'ntfy did not accept this notification. It is not retried.' },
  unmatched: { label: 'No match', color: 'gray', variant: 'outline', hint: 'Matched none of the feed’s keywords' },
  baseline: { label: 'First check', color: 'gray', variant: 'outline', hint: 'Already in the feed when it was added, so marked as seen without notifying' },
};

export function FeedHistory({ feeds = [], status = {}, feedFilter: controlledFilter, onFeedFilterChange }: FeedHistoryProps) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [checks, setChecks] = useState<CheckEvent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<HistoryView>('activity');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [localFilter, setLocalFilter] = useState<string | null>(null);
  const feedFilter = controlledFilter !== undefined ? controlledFilter : localFilter;
  const setFeedFilter = (url: string | null) => {
    setLimit(PAGE);
    (onFeedFilterChange ?? setLocalFilter)(url);
  };

  useEffect(() => {
    let cancelled = false;
    const fetchHistory = async () => {
      try {
        const response = await fetch('/api/history');
        if (!response.ok) throw new Error('Failed to fetch history');
        const data = await response.json();
        if (cancelled) return;
        setItems(data.entries || []);
        setChecks(data.checks || []);
      } catch (error) {
        console.error('Failed to fetch history:', error);
      } finally {
        if (!cancelled) setLoaded(true);
      }
    };
    fetchHistory();
    const interval = setInterval(fetchHistory, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of feeds) map.set(f.url, feedName(f.url, f.title, status[f.url]?.feedTitle));
    return map;
  }, [feeds, status]);
  const nameOf = (url: string) => names.get(url) ?? prettyUrl(url);

  const feedOptions = useMemo(() => {
    const urls = new Set<string>(feeds.map((f) => f.url));
    for (const i of items) urls.add(i.feedUrl);
    for (const c of checks) urls.add(c.feedUrl);
    return [...urls].map((url) => ({
      value: url,
      label: names.get(url) ?? `${prettyUrl(url)} (removed)`,
    }));
  }, [feeds, items, checks, names]);

  const rows = useMemo(
    () => buildHistoryRows(items, checks, { view, feedUrl: feedFilter, query }),
    [items, checks, view, feedFilter, query]
  );
  const shown = rows.slice(0, limit);

  // Group into days for sticky date headers.
  const days: { label: string; rows: HistoryRow[] }[] = [];
  for (const row of shown) {
    const label = dayLabel(row.at);
    if (days.length === 0 || days[days.length - 1].label !== label) days.push({ label, rows: [] });
    days[days.length - 1].rows.push(row);
  }

  const toggleFeed = (url: string) => setFeedFilter(feedFilter === url ? null : url);

  return (
    <div>
      <Group justify="space-between" align="flex-end" mb="md">
        <div>
          <Title order={2} fz={26}>History</Title>
          <Text c="dimmed" size="sm" mt={4}>{VIEW_HINT[view]}</Text>
        </div>
      </Group>

      <Group gap="sm" mb="xs" wrap="wrap">
        <SegmentedControl
          value={view}
          onChange={(v) => { setView(v as HistoryView); setLimit(PAGE); }}
          data={[
            { value: 'notifications', label: 'Notifications' },
            { value: 'activity', label: 'Activity' },
            { value: 'everything', label: 'Everything' },
          ]}
          radius="md"
        />
        <Select
          placeholder="All feeds"
          aria-label="Feed"
          data={feedOptions}
          value={feedFilter}
          onChange={setFeedFilter}
          clearable
          searchable
          nothingFoundMessage="No feed with that name"
          w={{ base: '100%', xs: 240 }}
          comboboxProps={{ width: 320, position: 'bottom-start' }}
        />
        <TextInput
          placeholder="Search item titles"
          aria-label="Search item titles"
          leftSection={<IconSearch size={16} />}
          rightSection={query ? <CloseButton size="sm" aria-label="Clear search" onClick={() => setQuery('')} /> : null}
          value={query}
          onChange={(e) => { setQuery(e.currentTarget.value); setLimit(PAGE); }}
          style={{ flex: 1, minWidth: 200 }}
        />
      </Group>

      {loaded && rows.length === 0 && (
        <Paper className="rw-surface" p={40} mt="md" style={{ borderStyle: 'dashed' }}>
          <Stack align="center" gap={6}>
            <Text fw={600}>{query ? 'No items match your search' : 'Nothing here yet'}</Text>
            <Text c="dimmed" size="sm" ta="center" maw={420}>
              {query
                ? 'Search looks at item titles in the current view and feed.'
                : view === 'notifications'
                  ? 'Notifications appear here when a new item matches a feed’s keywords. Switch to Activity to see checks.'
                  : 'Checks appear here after the next scheduled check, or press Check now.'}
            </Text>
          </Stack>
        </Paper>
      )}

      {days.map((day) => (
        <section key={day.label} aria-label={day.label}>
          <Text className="rw-day" size="xs" fw={650} c="dimmed">{day.label}</Text>
          <Paper className="rw-surface" style={{ overflow: 'hidden' }}>
            {day.rows.map((row) => (
              <div key={row.key} className="rw-row" data-kind={row.kind}>
                <div className="rw-col-count">
                  {row.count > 1 && (
                    <Tooltip label={countTooltip(row.count, row.firstAt, row.at, fullDate)}>
                      <span className="rw-count" tabIndex={0} aria-label={`Repeated ${row.count} times`}>×{row.count}</span>
                    </Tooltip>
                  )}
                </div>

                <Tooltip label={fullDate(row.at)}>
                  <Text className="rw-col-time" size="sm" c="dimmed" style={{ whiteSpace: "nowrap" }}>{clockTime(row.at)}</Text>
                </Tooltip>

                <div className="rw-col-feed" style={{ minWidth: 0, display: 'flex' }}>
                  <Tooltip
                    label={
                      <>
                        <Text size="xs" fw={600} style={{ wordBreak: 'break-all' }}>{row.feedUrl}</Text>
                        <Text size="xs" opacity={0.75}>{feedFilter === row.feedUrl ? 'Click to show all feeds' : 'Click to show only this feed'}</Text>
                      </>
                    }
                  >
                    <button type="button" className="rw-feedname" onClick={() => toggleFeed(row.feedUrl)}>
                      {nameOf(row.feedUrl)}
                    </button>
                  </Tooltip>
                </div>

                <div className="rw-col-main" style={{ minWidth: 0 }}>
                  {row.kind === 'item' ? (
                    <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
                      {row.link ? (
                        <Anchor href={row.link} target="_blank" rel="noopener noreferrer" size="sm" c="var(--mantine-color-text)" fw={500} truncate>
                          {row.title || row.link}
                        </Anchor>
                      ) : (
                        <Text size="sm" fw={500} truncate>{row.title || 'Untitled item'}</Text>
                      )}
                      {row.keywords.slice(0, 3).map((k) => (
                        <Badge key={k} size="sm" variant="default" radius="sm" tt="none" fw={500} style={{ flex: 'none' }}>{k}</Badge>
                      ))}
                    </Group>
                  ) : (
                    <Group gap={8} wrap="nowrap" style={{ minWidth: 0 }}>
                      {row.tone === 'error'
                        ? <IconAlertCircle size={15} color="var(--mantine-color-red-6)" style={{ flex: 'none' }} />
                        : <IconRefresh size={15} style={{ flex: 'none', opacity: 0.7 }} />}
                      <Text size="sm" c={row.tone === 'error' ? 'red' : row.tone === 'news' ? 'var(--mantine-color-text)' : undefined} truncate>
                        {row.summary}
                      </Text>
                    </Group>
                  )}
                </div>

                <div className="rw-col-outcome">
                  {row.kind === 'item' && (
                    <Tooltip label={OUTCOME_BADGE[row.outcome].hint}>
                      <Badge
                        size="sm"
                        radius="sm"
                        tt="none"
                        fw={600}
                        color={OUTCOME_BADGE[row.outcome].color}
                        variant={OUTCOME_BADGE[row.outcome].variant}
                      >
                        {OUTCOME_BADGE[row.outcome].label}
                      </Badge>
                    </Tooltip>
                  )}
                </div>
              </div>
            ))}
          </Paper>
        </section>
      ))}

      {rows.length > limit && (
        <Group justify="center" mt="lg">
          <Button variant="default" onClick={() => setLimit((l) => l + PAGE)}>
            Show {Math.min(PAGE, rows.length - limit)} more
          </Button>
        </Group>
      )}
    </div>
  );
}
