import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActionIcon, Alert, Avatar, Box, Button, Center, Container, Group, Loader, Menu, Tabs, Text,
  useMantineColorScheme,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconDeviceDesktop, IconLogout, IconMoon, IconRefresh, IconSun } from '@tabler/icons-react';
import { FeedForm } from './components/FeedForm';
import { FeedStatus } from './components/FeedStatus';
import { SettingsForm } from './components/SettingsForm';
import { FeedHistory } from './components/FeedHistory';
import { BrandMark } from './components/BrandMark';
import type { AppConfig, FeedStatus as FeedStatusType } from './types';
import type { NtfyAuthUpdate } from '../../shared/types';

type ConfigUpdate = Omit<AppConfig, 'ntfyAuth' | 'envLocked'> & { ntfyAuth?: NtfyAuthUpdate };

const TABS = ['feeds', 'status', 'history', 'settings'] as const;
type TabName = typeof TABS[number];

function tabFromHash(): TabName {
  const hash = window.location.hash.replace('#', '');
  return (TABS as readonly string[]).includes(hash) ? (hash as TabName) : 'feeds';
}

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json();
    return typeof body?.error === 'string' ? body.error : fallback;
  } catch {
    return fallback;
  }
}

function ColorSchemeMenu() {
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const Icon = colorScheme === 'dark' ? IconMoon : colorScheme === 'light' ? IconSun : IconDeviceDesktop;
  return (
    <Menu position="bottom-end" width={170}>
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" size="lg" aria-label="Appearance">
          <Icon size={18} stroke={1.7} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Label>Appearance</Menu.Label>
        <Menu.Item leftSection={<IconDeviceDesktop size={16} />} onClick={() => setColorScheme('auto')} data-active={colorScheme === 'auto' || undefined}>
          Match system
        </Menu.Item>
        <Menu.Item leftSection={<IconSun size={16} />} onClick={() => setColorScheme('light')}>Light</Menu.Item>
        <Menu.Item leftSection={<IconMoon size={16} />} onClick={() => setColorScheme('dark')}>Dark</Menu.Item>
      </Menu.Dropdown>
    </Menu>
  );
}

export default function App() {
  const [config, setConfig] = useState<AppConfig>({
    feeds: [],
    ntfyServerAddress: 'https://ntfy.sh',
    checkIntervalMinutes: 15,
    defaultNtfyTopic: 'rss',
    ntfyAuth: { type: 'none', username: '', secretSet: false, fromEnv: false },
    envLocked: [],
  });
  const [status, setStatus] = useState<Record<string, FeedStatusType>>({});
  const [loaded, setLoaded] = useState(false);
  const [checking, setChecking] = useState(false);
  const [tab, setTab] = useState<TabName>(tabFromHash);
  const [historyFeed, setHistoryFeed] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<{ name?: string; email?: string } | null>(null);
  const [oidcMode, setOidcMode] = useState(false);
  const [sessionEnded, setSessionEnded] = useState(false);
  const logoutForm = useRef<HTMLFormElement>(null);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.mode === 'oidc') {
          setOidcMode(true);
          setAuthUser(data.user ?? null);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const changeTab = (value: string | null) => {
    const next = (value ?? 'feeds') as TabName;
    setTab(next);
    window.history.replaceState(null, '', `#${next}`);
  };

  const fetchConfig = useCallback(async () => {
    try {
      const response = await fetch('/api/config');
      if (!response.ok) throw new Error(await readError(response, 'Could not load settings'));
      setConfig(await response.json());
    } catch (error) {
      console.error('Failed to fetch config:', error);
    }
  }, []);

  const fetchStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/status');
      setSessionEnded(response.status === 401);
      if (response.ok) setStatus(await response.json());
    } catch (error) {
      console.error('Failed to fetch status:', error);
    }
  }, []);

  useEffect(() => {
    Promise.all([fetchConfig(), fetchStatus()]).finally(() => setLoaded(true));
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, [fetchConfig, fetchStatus]);

  /** POSTs a full config. Returns true on success and shows a toast either way. */
  const saveConfig = async (next: ConfigUpdate, successMessage: string) => {
    try {
      const response = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(next),
      });
      if (!response.ok) throw new Error(await readError(response, 'Could not save'));
      await Promise.all([fetchConfig(), fetchStatus()]);
      notifications.show({ message: successMessage, color: 'teal' });
      return true;
    } catch (error) {
      notifications.show({ title: 'Not saved', message: error instanceof Error ? error.message : String(error), color: 'red' });
      return false;
    }
  };

  const handleFeedSubmit = (feeds: AppConfig['feeds']) => {
    // Send the saved auth type only; omitting the secret keeps the stored one.
    const { ntfyAuth, envLocked: _envLocked, ...rest } = config;
    void _envLocked;
    return saveConfig({ ...rest, ntfyAuth: ntfyAuth ? { type: ntfyAuth.type, username: ntfyAuth.username } : undefined, feeds }, 'Feeds saved');
  };

  const handleSettingsSubmit = (ntfyServerAddress: string, checkIntervalMinutes: number, defaultNtfyTopic: string, ntfyAuth: NtfyAuthUpdate) =>
    saveConfig({ feeds: config.feeds, ntfyServerAddress, checkIntervalMinutes, defaultNtfyTopic, ntfyAuth }, 'Settings saved');

  const sendTest = async (topic?: string) => {
    try {
      const response = await fetch('/api/test-notification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic }),
      });
      if (!response.ok) throw new Error(await readError(response, 'Test notification failed'));
      notifications.show({ message: `Test notification sent to ${topic || config.defaultNtfyTopic}`, color: 'teal' });
    } catch (error) {
      notifications.show({ title: 'Test failed', message: error instanceof Error ? error.message : String(error), color: 'red' });
    }
  };

  const handleCheckNow = async () => {
    setChecking(true);
    const poll = setInterval(fetchStatus, 1000);
    try {
      const response = await fetch('/api/check', { method: 'POST' });
      if (!response.ok) throw new Error(await readError(response, 'Check failed'));
      notifications.show({ message: `Checked ${config.feeds.length === 1 ? '1 feed' : `${config.feeds.length} feeds`}`, color: 'teal' });
    } catch (error) {
      notifications.show({ title: 'Check failed', message: error instanceof Error ? error.message : String(error), color: 'red' });
    } finally {
      clearInterval(poll);
      await fetchStatus();
      setChecking(false);
    }
  };

  const showFeedHistory = (url: string) => {
    setHistoryFeed(url);
    changeTab('history');
  };

  const initials = (authUser?.name || authUser?.email || '?').trim().slice(0, 1).toUpperCase();

  return (
    <Tabs value={tab} onChange={changeTab} variant="unstyled" keepMounted={false}>
      <header className="rw-header">
        <Container size="lg" py={10}>
          <Group justify="space-between" wrap="nowrap" gap="md">
            <Group gap={10} wrap="nowrap">
              <BrandMark size={30} />
              <Text fw={650} fz={17} visibleFrom="xs" style={{ letterSpacing: '-0.01em' }}>RSS Watcher</Text>
            </Group>

            <Tabs.List className="rw-tabs-list" visibleFrom="sm">
              {TABS.map((t) => (
                <Tabs.Tab key={t} value={t} className="rw-tab">
                  {t[0].toUpperCase() + t.slice(1)}
                </Tabs.Tab>
              ))}
            </Tabs.List>

            <Group gap={6} wrap="nowrap">
              <Button
                onClick={handleCheckNow}
                loading={checking}
                leftSection={<IconRefresh size={16} stroke={2} />}
                disabled={config.feeds.length === 0}
              >
                Check now
              </Button>
              <ColorSchemeMenu />
              {oidcMode && (
                <Menu position="bottom-end" width={220}>
                  <Menu.Target>
                    <ActionIcon variant="subtle" color="gray" size="lg" radius="xl" aria-label="Account">
                      <Avatar size={28} radius="xl" color="beacon">{initials}</Avatar>
                    </ActionIcon>
                  </Menu.Target>
                  <Menu.Dropdown>
                    <Menu.Label>Signed in as</Menu.Label>
                    <Box px="sm" pb="xs">
                      <Text size="sm" fw={550} truncate>{authUser?.name}</Text>
                      {authUser?.email && <Text size="xs" c="dimmed" truncate>{authUser.email}</Text>}
                    </Box>
                    <Menu.Divider />
                    <Menu.Item leftSection={<IconLogout size={16} />} onClick={() => logoutForm.current?.submit()}>
                      Sign out
                    </Menu.Item>
                  </Menu.Dropdown>
                </Menu>
              )}
            </Group>
          </Group>

          <Tabs.List className="rw-tabs-list" hiddenFrom="sm" mt={10} grow>
            {TABS.map((t) => (
              <Tabs.Tab key={t} value={t} className="rw-tab">
                {t[0].toUpperCase() + t.slice(1)}
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Container>
      </header>
      <form ref={logoutForm} method="POST" action="/auth/logout" hidden />

      <Container size="lg" py="xl">
        {/* Not an automatic redirect: that would discard unsaved edits. */}
        {oidcMode && sessionEnded && (
          <Alert color="yellow" mb="lg" title="Your session has ended">
            <Group justify="space-between" gap="md">
              <Text size="sm">Sign in again to continue. Unsaved changes on this page will be lost.</Text>
              <Button component="a" href="/auth/login" size="xs">Sign in</Button>
            </Group>
          </Alert>
        )}
        {!loaded ? (
          <Center h={240}><Loader size="sm" /></Center>
        ) : (
          <>
            <Tabs.Panel value="feeds">
              <FeedForm
                initialFeeds={config.feeds}
                onSubmit={handleFeedSubmit}
                defaultTopic={config.defaultNtfyTopic}
                status={status}
                onTestNotification={sendTest}
              />
            </Tabs.Panel>

            <Tabs.Panel value="status">
              <FeedStatus
                status={status}
                feeds={config.feeds}
                checkIntervalMinutes={config.checkIntervalMinutes}
                onShowHistory={showFeedHistory}
                onAddFeed={() => changeTab('feeds')}
              />
            </Tabs.Panel>

            <Tabs.Panel value="history">
              <FeedHistory
                feeds={config.feeds}
                status={status}
                feedFilter={historyFeed}
                onFeedFilterChange={setHistoryFeed}
              />
            </Tabs.Panel>

            <Tabs.Panel value="settings">
              <SettingsForm
                initialNtfyServerAddress={config.ntfyServerAddress}
                initialCheckInterval={config.checkIntervalMinutes}
                initialDefaultNtfyTopic={config.defaultNtfyTopic}
                initialNtfyAuth={config.ntfyAuth ?? { type: 'none', username: '', secretSet: false, fromEnv: false }}
                envLocked={config.envLocked ?? []}
                onSubmit={handleSettingsSubmit}
                onTestNotification={() => sendTest()}
              />
            </Tabs.Panel>
          </>
        )}
      </Container>
    </Tabs>
  );
}
