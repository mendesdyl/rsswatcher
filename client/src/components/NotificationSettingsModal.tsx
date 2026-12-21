import { Modal, TextInput, Switch, Select, Stack, Button, Group, Text, Divider, SimpleGrid } from '@mantine/core';
import { NotificationSettings, NtfyPriority } from 'shared/types';
import { useState, useEffect } from 'react';

interface NotificationSettingsModalProps {
  opened: boolean;
  onClose: () => void;
  settings: NotificationSettings;
  defaultTopic?: string;
  onSave: (settings: NotificationSettings) => void;
  /** Sends a test notification to the given topic (or the Default Topic). */
  onTest?: (topic?: string) => Promise<void> | void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Stack gap="sm">
      <Text fw={600} size="sm">{title}</Text>
      {children}
    </Stack>
  );
}

export function NotificationSettingsModal({ opened, onClose, settings, defaultTopic, onSave, onTest }: NotificationSettingsModalProps) {
  const [localSettings, setLocalSettings] = useState<NotificationSettings>(settings);
  const [isTesting, setIsTesting] = useState(false);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  const handleSave = () => {
    onSave(localSettings);
    onClose();
  };

  const updateSettings = (newSettings: Partial<NotificationSettings>) => {
    setLocalSettings(current => ({ ...current, ...newSettings }));
  };

  const handleTestNotification = async () => {
    if (!onTest) return;
    setIsTesting(true);
    try {
      await onTest(localSettings.ntfyTopic?.trim() || undefined);
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <Modal opened={opened} onClose={onClose} title={<Text fw={650} size="lg">Notification settings</Text>} size="lg">
      <Stack gap="lg">
        <Section title="Delivery">
          <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
            <TextInput
              label="Topic"
              placeholder={defaultTopic ? `${defaultTopic} (default)` : 'your-topic'}
              value={localSettings.ntfyTopic || ''}
              onChange={(event) => updateSettings({ ntfyTopic: event.currentTarget.value || undefined })}
            />
            <Select
              label="Priority"
              allowDeselect={false}
              data={[
                { value: 'urgent', label: 'Urgent' },
                { value: 'high', label: 'High' },
                { value: 'default', label: 'Default' },
                { value: 'low', label: 'Low' },
                { value: 'min', label: 'Min' },
              ]}
              value={localSettings.priority}
              onChange={(value) => updateSettings({ priority: value as NtfyPriority })}
            />
          </SimpleGrid>
          <Text size="xs" c="dimmed">Leave the topic empty to use the default topic from Settings. Publishing uses the credentials from Settings for every topic.</Text>
        </Section>

        <Divider />

        <Section title="Content">
          <Switch
            label="Use the item's title"
            checked={localSettings.usePostTitle}
            onChange={(event) => updateSettings({ usePostTitle: event.currentTarget.checked })}
          />
          {!localSettings.usePostTitle && (
            <TextInput
              aria-label="Custom title"
              placeholder="Custom title"
              value={localSettings.customTitle || ''}
              onChange={(event) => updateSettings({ customTitle: event.currentTarget.value })}
            />
          )}
          <Switch
            label="Use the item's description"
            checked={localSettings.usePostDescription}
            onChange={(event) => updateSettings({ usePostDescription: event.currentTarget.checked })}
          />
          {!localSettings.usePostDescription && (
            <TextInput
              aria-label="Custom description"
              placeholder="Custom description"
              value={localSettings.customDescription || ''}
              onChange={(event) => updateSettings({ customDescription: event.currentTarget.value })}
            />
          )}
        </Section>

        <Divider />

        <Section title="Extras">
          <Switch
            label="Append the item link to the message"
            checked={localSettings.appendLink}
            onChange={(event) => updateSettings({ appendLink: event.currentTarget.checked })}
          />
          <Switch
            label="Add matched keywords as tags"
            checked={localSettings.includeKeywordTags}
            onChange={(event) => updateSettings({ includeKeywordTags: event.currentTarget.checked })}
          />
          <Switch
            label="Add an Open button that opens the item"
            checked={localSettings.includeOpenAction}
            onChange={(event) => updateSettings({ includeOpenAction: event.currentTarget.checked })}
          />
        </Section>

        <Group justify="space-between" mt="xs">
          {onTest ? (
            <Button onClick={handleTestNotification} loading={isTesting} variant="default">
              Send test
            </Button>
          ) : <span />}
          <Group gap="xs">
            <Button variant="subtle" color="gray" onClick={onClose}>Cancel</Button>
            <Button onClick={handleSave}>Save</Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
