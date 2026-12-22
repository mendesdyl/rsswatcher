import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import App from '../App';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** Stubs the API. Flip `signedIn` to simulate the session ending while the page is open. */
function stubApi(mode: 'oidc' | 'basic' = 'oidc') {
  const api = { signedIn: true };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (!api.signedIn) return json({ error: 'Authentication required' }, 401);
    if (url === '/api/auth/me') {
      return json(mode === 'oidc' ? { mode, user: { name: 'Test User', email: 'test@example.com' } } : { mode });
    }
    if (url === '/api/config') {
      return json({ feeds: [], ntfyServerAddress: 'https://ntfy.example', checkIntervalMinutes: 15, defaultNtfyTopic: 'rss', envLocked: [] });
    }
    return json({});
  }));
  return api;
}

const renderApp = () => render(<MantineProvider><App /></MantineProvider>);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Sign out', () => {
  it('POSTs the logout form', async () => {
    stubApi();
    const submit = vi.spyOn(HTMLFormElement.prototype, 'submit').mockImplementation(() => {});
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'Account' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }));
    expect(submit).toHaveBeenCalledOnce();
    const form = submit.mock.contexts[0] as HTMLFormElement;
    expect(form.getAttribute('action')).toBe('/auth/logout');
    expect(form.method).toBe('post');
  });

  it('is not offered outside OIDC mode', async () => {
    stubApi('basic');
    renderApp();
    await screen.findByText('No feeds yet');
    expect(screen.queryByRole('button', { name: 'Account' })).toBeNull();
  });
});

describe('session expiry while the page is open', () => {
  async function expireSession(mode: 'oidc' | 'basic') {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const api = stubApi(mode);
    renderApp();
    await screen.findByText('No feeds yet');
    if (mode === 'oidc') await screen.findByRole('button', { name: 'Account' });
    expect(screen.queryByText(/session has ended/i)).toBeNull();
    api.signedIn = false;
    await act(() => vi.advanceTimersByTimeAsync(5000));
    return api;
  }

  it('offers to sign in again, and stops once signed in elsewhere', async () => {
    const api = await expireSession('oidc');
    expect(await screen.findByText(/session has ended/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/auth/login');
    api.signedIn = true;
    await act(() => vi.advanceTimersByTimeAsync(5000));
    await waitFor(() => expect(screen.queryByText(/session has ended/i)).toBeNull());
  });

  it('stays quiet in basic auth mode, where the browser prompts', async () => {
    await expireSession('basic');
    expect(screen.queryByText(/session has ended/i)).toBeNull();
  });
});
