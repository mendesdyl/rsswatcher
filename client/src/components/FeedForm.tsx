import { ActionIcon, Badge, Box, Button, Grid, Group, Paper, Stack, TagsInput, Text, TextInput, Title, Tooltip, Transition } from '@mantine/core';
import { useForm } from '@mantine/form';
import { randomId } from '@mantine/hooks';
import { IconAlertTriangle, IconBellCog, IconPlus, IconSend, IconTrash } from '@tabler/icons-react';
import { FeedConfig, NotificationSettings } from 'shared/types';
import { useEffect, useState } from 'react';
import { NotificationSettingsModal } from './NotificationSettingsModal';
import { effectiveTopic } from '../effectiveTopic';
import { isHttpUrl } from '../validation';
import type { FeedStatus } from '../types';
import { BrandMark } from './BrandMark';

interface FeedFormProps {
  initialFeeds: FeedConfig[];
  onSubmit: (feeds: FeedConfig[]) => Promise<boolean> | void;
  defaultTopic?: string;
  status?: Record<string, FeedStatus>;
  onTestNotification?: (topic?: string) => Promise<void> | void;
}

const defaultNotificationSettings: NotificationSettings = {
  usePostTitle: true,
  usePostDescription: true,
  appendLink: false,
  priority: 'low',
  includeKeywordTags: true,
  includeOpenAction: true,
};

const keywordHelp = (
  <>Keywords match item titles and content, ignoring case. <b>*</b> matches every item. A feed with no keywords never notifies.</>
);

type FormFeed = FeedConfig & { _id: string };

function toFormFeeds(feeds: FeedConfig[]): FormFeed[] {
  return feeds.map((feed) => ({
    ...feed,
    title: feed.title ?? '',
    notificationSettings: feed.notificationSettings || defaultNotificationSettings,
    _id: randomId(),
  }));
}

function fromFormFeeds(feeds: FormFeed[]): FeedConfig[] {
  return feeds.map(({ _id, title, ...rest }) => {
    void _id;
    const name = title?.trim();
    return { ...rest, url: rest.url.trim(), ...(name ? { title: name } : {}) };
  });
}

export function FeedForm({ initialFeeds, onSubmit, defaultTopic = '', status = {}, onTestNotification }: FeedFormProps) {
  const [editingNotificationIndex, setEditingNotificationIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [keywordsFocusedId, setKeywordsFocusedId] = useState<string | null>(null);

  const form = useForm<{ feeds: FormFeed[] }>({
    initialValues: { feeds: toFormFeeds(initialFeeds) },
    validate: {
      feeds: {
        url: (value) => (isHttpUrl(value) ? null : 'Enter a full http:// or https:// feed URL'),
      },
    },
  });

  useEffect(() => {
    const values = { feeds: toFormFeeds(initialFeeds) };
    form.setInitialValues(values);
    form.setValues(values);
    form.resetDirty(values);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFeeds]);

  const addFeed = () => {
    form.insertListItem('feeds', {
      url: '',
      title: '',
      keywords: [],
      notificationSettings: defaultNotificationSettings,
      _id: randomId(),
    });
  };

  const save = async (feeds: FormFeed[]) => {
    setSaving(true);
    try {
      await onSubmit(fromFormFeeds(feeds));
    } finally {
      setSaving(false);
    }
  };

  const handleNotificationSettingsSave = (settings: NotificationSettings) => {
    if (editingNotificationIndex === null) return;
    form.setFieldValue(`feeds.${editingNotificationIndex}.notificationSettings`, settings);
    setEditingNotificationIndex(null);
    const updated = form.values.feeds.map((feed, i) => (i === editingNotificationIndex ? { ...feed, notificationSettings: settings } : feed));
    if (!form.validate().hasErrors) void save(updated);
  };

  const feeds = form.values.feeds;
  const dirty = form.isDirty();

  return (
    <Box pb={dirty ? 88 : 0}>
      <form onSubmit={form.onSubmit((values) => save(values.feeds))}>
        <Group justify="space-between" align="flex-end" mb="lg" wrap="nowrap">
          <div>
            <Title order={2} fz={26}>Feeds</Title>
            <Text c="dimmed" size="sm" mt={4}>{keywordHelp}</Text>
          </div>
          {feeds.length > 0 && (
            <Button variant="default" leftSection={<IconPlus size={16} />} onClick={addFeed} style={{ flexShrink: 0 }}>
              Add feed
            </Button>
          )}
        </Group>

        {feeds.length === 0 && (
          <Paper className="rw-surface" p={40} style={{ borderStyle: 'dashed' }}>
            <Stack align="center" gap="sm">
              <BrandMark size={40} />
              <Text fw={600} size="lg" mt={4}>No feeds yet</Text>
              <Text c="dimmed" size="sm" ta="center" maw={360}>
                Add an RSS or Atom feed and the keywords to watch for. Matching items are sent to ntfy.
              </Text>
              <Button mt="xs" leftSection={<IconPlus size={16} />} onClick={addFeed}>Add feed</Button>
            </Stack>
          </Paper>
        )}

        <Stack gap="sm">
          {feeds.map((feed, index) => {
            const fetchedTitle = status[feed.url]?.feedTitle;
            const topic = effectiveTopic(feed, defaultTopic);
            const usesDefault = !feed.notificationSettings?.ntfyTopic?.trim();
            return (
              <Paper key={feed._id} className="rw-surface rw-feed-card" p="md">
                <Grid gutter="sm" align="flex-start">
                  <Grid.Col span={{ base: 12, md: 3 }}>
                    <TextInput
                      label="Name"
                      placeholder={fetchedTitle || 'Optional'}
                      {...form.getInputProps(`feeds.${index}.title`)}
                    />
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, md: 5 }}>
                    <TextInput
                      label="Feed URL"
                      placeholder="https://example.com/feed.xml"
                      required
                      withAsterisk={false}
                      inputMode="url"
                      {...form.getInputProps(`feeds.${index}.url`)}
                    />
                  </Grid.Col>
                  <Grid.Col span={{ base: 12, md: 4 }}>
                    <Tooltip label={keywordHelp} opened={keywordsFocusedId === feed._id} position="top">
                      <Box>
                        <TagsInput
                          label="Keywords"
                          placeholder={feed.keywords.length ? '' : 'Type, then Enter'}
                          splitChars={[',', ';']}
                          acceptValueOnBlur
                          styles={{ inputField: { minWidth: 48, flex: 1 } }}
                          onFocus={() => setKeywordsFocusedId(feed._id)}
                          onBlur={() => setKeywordsFocusedId(null)}
                          value={feed.keywords}
                          onChange={(value) => form.setFieldValue(`feeds.${index}.keywords`, value.map((v) => v.trim()).filter(Boolean))}
                        />
                      </Box>
                    </Tooltip>
                  </Grid.Col>
                </Grid>

                <Group justify="space-between" mt="sm" gap="xs">
                  <Group gap={8}>
                    <Tooltip label={usesDefault ? 'Default topic from Settings. Change it per feed in notification settings.' : 'This feed has its own topic.'}>
                      <Badge variant="light" color="gray" radius="sm" leftSection={<IconSend size={12} />} tt="none" fw={550}>
                        {topic || 'no topic'}{usesDefault ? ' (default)' : ''}
                      </Badge>
                    </Tooltip>
                    {feed.keywords.length === 0 && (
                      <Badge variant="light" color="yellow" radius="sm" leftSection={<IconAlertTriangle size={12} />} tt="none" fw={550}>
                        No keywords: never notifies
                      </Badge>
                    )}
                    {feed.keywords.includes('*') && (
                      <Badge variant="light" color="beacon" radius="sm" tt="none" fw={550}>Every item</Badge>
                    )}
                  </Group>
                  <Group gap={2}>
                    <Tooltip label="Notification settings">
                      <ActionIcon variant="subtle" color="gray" size="lg" onClick={() => setEditingNotificationIndex(index)} aria-label="Notification settings">
                        <IconBellCog size={18} stroke={1.7} />
                      </ActionIcon>
                    </Tooltip>
                    <Tooltip label="Remove feed">
                      <ActionIcon variant="subtle" color="red" size="lg" onClick={() => form.removeListItem('feeds', index)} aria-label="Remove feed">
                        <IconTrash size={18} stroke={1.7} />
                      </ActionIcon>
                    </Tooltip>
                  </Group>
                </Group>
              </Paper>
            );
          })}
        </Stack>

        <Transition mounted={dirty} transition="slide-up" duration={160}>
          {(styles) => (
            <Box style={{ ...styles, position: 'fixed', left: 0, right: 0, bottom: 20, zIndex: 150, pointerEvents: 'none' }}>
              <Paper
                shadow="lg"
                radius="xl"
                p={8}
                pl="lg"
                mx="auto"
                maw={460}
                className="rw-surface"
                style={{ pointerEvents: 'auto' }}
              >
                <Group justify="space-between" wrap="nowrap">
                  <Text size="sm" fw={550}>Unsaved changes</Text>
                  <Group gap={6} wrap="nowrap">
                    <Button variant="subtle" color="gray" radius="xl" onClick={() => form.reset()}>Discard</Button>
                    <Button type="submit" radius="xl" loading={saving}>Save feeds</Button>
                  </Group>
                </Group>
              </Paper>
            </Box>
          )}
        </Transition>
      </form>

      <NotificationSettingsModal
        opened={editingNotificationIndex !== null}
        onClose={() => setEditingNotificationIndex(null)}
        settings={editingNotificationIndex !== null ? feeds[editingNotificationIndex].notificationSettings : defaultNotificationSettings}
        defaultTopic={defaultTopic}
        onSave={handleNotificationSettingsSave}
        onTest={onTestNotification}
      />
    </Box>
  );
}
