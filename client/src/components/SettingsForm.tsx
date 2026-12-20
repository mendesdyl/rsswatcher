import { TextInput, NumberInput, Button, Stack, Group, Paper, Text, Select, PasswordInput } from '@mantine/core';
import type { NtfyAuthType, NtfyAuthUpdate, NtfyAuthView } from '../../../shared/types';
import { useForm } from '@mantine/form';
import { useEffect } from 'react';

interface SettingsFormProps {
  initialNtfyServerAddress: string;
  initialCheckInterval: number;
  initialDefaultNtfyTopic: string;
  initialNtfyAuth: NtfyAuthView;
  onSubmit: (ntfyServerAddress: string, checkInterval: number, defaultNtfyTopic: string, ntfyAuth: NtfyAuthUpdate) => void;
}

export function SettingsForm({
  initialNtfyServerAddress,
  initialCheckInterval,
  initialDefaultNtfyTopic,
  initialNtfyAuth,
  onSubmit,
}: SettingsFormProps) {
  const form = useForm({
    initialValues: {
      ntfyServerAddress: initialNtfyServerAddress,
      checkInterval: initialCheckInterval,
      defaultNtfyTopic: initialDefaultNtfyTopic,
      authType: initialNtfyAuth.type as NtfyAuthType,
      authUsername: initialNtfyAuth.username,
      authSecret: '',
    },
    validate: {
      ntfyServerAddress: (value) =>
        !value || value.trim().length === 0 ? 'Ntfy server address is required' : null,
      checkInterval: (value) =>
        !value || value < 1 ? 'Check interval must be at least 1 minute' : null,
      defaultNtfyTopic: (value) =>
        !value || value.trim().length === 0 ? 'Default ntfy topic is required' : null,
    },
  });

  useEffect(() => {
    form.setValues({
      ntfyServerAddress: initialNtfyServerAddress,
      checkInterval: initialCheckInterval,
      defaultNtfyTopic: initialDefaultNtfyTopic,
      authType: initialNtfyAuth.type,
      authUsername: initialNtfyAuth.username,
      authSecret: '',
    });
  }, [initialNtfyServerAddress, initialCheckInterval, initialDefaultNtfyTopic, initialNtfyAuth]);

  const fromEnv = initialNtfyAuth.fromEnv;
  const envNote = 'set via environment';

  return (
    <form onSubmit={form.onSubmit((values) => {
      const ntfyAuth: NtfyAuthUpdate = { type: values.authType, username: values.authUsername };
      // Absent secret = keep the saved one.
      if (values.authSecret !== '') ntfyAuth.secret = values.authSecret;
      onSubmit(values.ntfyServerAddress, values.checkInterval, values.defaultNtfyTopic, ntfyAuth);
    })}>
      <Stack>
        {/* Notification Settings Section */}
        <Paper withBorder p="md">
          <Stack>
            <Text fw={500} size="sm">Ntfy Settings</Text>
            <TextInput
              label="Server Address"
              placeholder="https://ntfy.sh"
              required
              {...form.getInputProps('ntfyServerAddress')}
            />
            <TextInput
              label="Default Topic"
              placeholder="rss"
              description="Used when a feed doesn't have a specific topic configured"
              required
              {...form.getInputProps('defaultNtfyTopic')}
            />
            <Select
              label="Authentication"
              description={fromEnv ? envNote : 'How to authenticate when publishing to a protected ntfy server'}
              data={[
                { value: 'none', label: 'None' },
                { value: 'token', label: 'Token' },
                { value: 'basic', label: 'Username + password' },
              ]}
              allowDeselect={false}
              disabled={fromEnv}
              {...form.getInputProps('authType')}
            />
            {form.values.authType === 'basic' && (
              <TextInput
                label="Username"
                description={fromEnv ? envNote : undefined}
                readOnly={fromEnv}
                {...form.getInputProps('authUsername')}
              />
            )}
            {form.values.authType !== 'none' && (
              <PasswordInput
                label={form.values.authType === 'token' ? 'Access token' : 'Password'}
                description={fromEnv ? envNote : 'Write-only. Leave blank to keep the saved value.'}
                placeholder={initialNtfyAuth.secretSet ? '•••• saved' : ''}
                readOnly={fromEnv}
                {...form.getInputProps('authSecret')}
              />
            )}
          </Stack>
        </Paper>

        {/* Feed Check Settings Section */}
        <Paper withBorder p="md">
          <Stack>
            <Text fw={500} size="sm">Monitoring Settings</Text>
            <NumberInput
              label="Check Interval"
              description="How often to check feeds for new posts (in minutes)"
              placeholder="15"
              min={1}
              required
              {...form.getInputProps('checkInterval')}
            />
          </Stack>
        </Paper>

        <Group justify="flex-end" mt="md">
          <Button type="submit">Save Settings</Button>
        </Group>
      </Stack>
    </form>
  );
} 