import { TextInput, NumberInput, Button, Stack, Group, Paper, Text, Title, PasswordInput, SegmentedControl, Input, Grid, Badge, Tooltip } from '@mantine/core';
import { IconLock } from '@tabler/icons-react';
import type { EnvLockableSetting, NtfyAuthType, NtfyAuthUpdate, NtfyAuthView } from '../../../shared/types';
import { useForm } from '@mantine/form';
import { useEffect, useState } from 'react';
import { ENV_VAR_NAMES } from '../types';

interface SettingsFormProps {
  initialNtfyServerAddress: string;
  initialCheckInterval: number;
  initialDefaultNtfyTopic: string;
  initialNtfyAuth: NtfyAuthView;
  /** Settings fixed by environment variables; shown disabled. */
  envLocked?: EnvLockableSetting[];
  onSubmit: (ntfyServerAddress: string, checkInterval: number, defaultNtfyTopic: string, ntfyAuth: NtfyAuthUpdate) => Promise<boolean> | void;
  onTestNotification?: () => Promise<void> | void;
}

function EnvBadge({ variable }: { variable?: string }) {
  return (
    <Tooltip label={variable ? `Set by ${variable}. Change it in the container's environment.` : 'Set by environment variables. Change them in the container’s environment.'}>
      <Badge size="xs" variant="light" color="gray" radius="sm" leftSection={<IconLock size={10} />} tt="none" fw={600} ml={6} style={{ verticalAlign: 'middle' }}>
        Environment
      </Badge>
    </Tooltip>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <Paper className="rw-surface" p="lg">
      <Grid gutter="lg">
        <Grid.Col span={{ base: 12, md: 4 }}>
          <Text fw={600}>{title}</Text>
          <Text size="sm" c="dimmed" mt={4}>{description}</Text>
        </Grid.Col>
        <Grid.Col span={{ base: 12, md: 8 }}>
          <Stack gap="md">{children}</Stack>
        </Grid.Col>
      </Grid>
    </Paper>
  );
}

interface SettingsValues {
  ntfyServerAddress: string;
  checkInterval: number;
  defaultNtfyTopic: string;
  authType: NtfyAuthType;
  authUsername: string;
  authSecret: string;
}

export function SettingsForm({
  initialNtfyServerAddress,
  initialCheckInterval,
  initialDefaultNtfyTopic,
  initialNtfyAuth,
  envLocked = [],
  onSubmit,
  onTestNotification,
}: SettingsFormProps) {
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const locked = (key: EnvLockableSetting) => envLocked.includes(key);

  const form = useForm<SettingsValues>({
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
    const values: SettingsValues = {
      ntfyServerAddress: initialNtfyServerAddress,
      checkInterval: initialCheckInterval,
      defaultNtfyTopic: initialDefaultNtfyTopic,
      authType: initialNtfyAuth.type,
      authUsername: initialNtfyAuth.username,
      authSecret: '',
    };
    form.setInitialValues(values);
    form.setValues(values);
    form.resetDirty(values);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialNtfyServerAddress, initialCheckInterval, initialDefaultNtfyTopic, initialNtfyAuth]);

  const authFromEnv = initialNtfyAuth.fromEnv;
  const authType = form.values.authType;

  const runTest = async () => {
    if (!onTestNotification) return;
    setTesting(true);
    try {
      await onTestNotification();
    } finally {
      setTesting(false);
    }
  };

  return (
    <form onSubmit={form.onSubmit(async (values) => {
      const ntfyAuth: NtfyAuthUpdate = { type: values.authType, username: values.authUsername };
      // Absent secret = keep the saved one.
      if (values.authSecret !== '') ntfyAuth.secret = values.authSecret;
      setSaving(true);
      try {
        await onSubmit(values.ntfyServerAddress, values.checkInterval, values.defaultNtfyTopic, ntfyAuth);
      } finally {
        setSaving(false);
      }
    })}>
      <Group justify="space-between" align="flex-end" mb="lg">
        <div>
          <Title order={2} fz={26}>Settings</Title>
          <Text c="dimmed" size="sm" mt={4}>
            Fields marked Environment are set by the container's environment variables and can't be changed here.
          </Text>
        </div>
      </Group>

      <Stack gap="md">
        <Section title="ntfy server" description="Where notifications are published, and the topic feeds use unless they set their own.">
          <TextInput
            label={<>Server address{locked('ntfyServerAddress') && <EnvBadge variable={ENV_VAR_NAMES.ntfyServerAddress} />}</>}
            placeholder="https://ntfy.sh"
            required
            withAsterisk={false}
            disabled={locked('ntfyServerAddress')}
            {...form.getInputProps('ntfyServerAddress')}
          />
          <TextInput
            label={<>Default topic{locked('defaultNtfyTopic') && <EnvBadge variable={ENV_VAR_NAMES.defaultNtfyTopic} />}</>}
            placeholder="rss"
            description="Used by every feed that doesn't set its own topic."
            required
            withAsterisk={false}
            disabled={locked('defaultNtfyTopic')}
            {...form.getInputProps('defaultNtfyTopic')}
          />
        </Section>

        <Section
          title="Publishing credentials"
          description="For an ntfy server with access control. Used for every topic, so the account or token needs write access to each topic your feeds use."
        >
          <Input.Wrapper label={<>Authentication{authFromEnv && <EnvBadge />}</>}>
            <SegmentedControl
              mt={4}
              fullWidth
              disabled={authFromEnv}
              data={[
                { value: 'none', label: 'None' },
                { value: 'token', label: 'Access token' },
                { value: 'basic', label: 'Username + password' },
              ]}
              {...form.getInputProps('authType')}
            />
          </Input.Wrapper>
          {authType === 'basic' && (
            <TextInput
              label="Username"
              disabled={authFromEnv}
              autoComplete="off"
              {...form.getInputProps('authUsername')}
            />
          )}
          {authType !== 'none' && (
            <PasswordInput
              label={authType === 'token' ? 'Access token' : 'Password'}
              description={authFromEnv ? undefined : 'Write-only. Leave blank to keep the saved value.'}
              placeholder={initialNtfyAuth.secretSet ? '•••••••• saved' : authType === 'token' ? 'tk_…' : ''}
              disabled={authFromEnv}
              autoComplete="new-password"
              {...form.getInputProps('authSecret')}
            />
          )}
        </Section>

        <Section title="Checking" description="How often every feed is fetched for new items.">
          <NumberInput
            label={<>Check interval{locked('checkIntervalMinutes') && <EnvBadge variable={ENV_VAR_NAMES.checkIntervalMinutes} />}</>}
            placeholder="15"
            suffix=" min"
            min={1}
            allowDecimal={false}
            required
            withAsterisk={false}
            disabled={locked('checkIntervalMinutes')}
            maw={220}
            {...form.getInputProps('checkInterval')}
          />
        </Section>

        <Group justify="space-between" mt="xs">
          {onTestNotification ? (
            <Tooltip label="Sends to the default topic using the saved settings">
              <Button variant="default" onClick={runTest} loading={testing}>Send test notification</Button>
            </Tooltip>
          ) : <span />}
          <Button type="submit" loading={saving} disabled={!form.isDirty()}>Save settings</Button>
        </Group>
      </Stack>
    </form>
  );
}
