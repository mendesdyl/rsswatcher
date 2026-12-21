import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { SettingsForm } from '../SettingsForm';
import type { EnvLockableSetting, NtfyAuthView } from '../../../../shared/types';

function renderForm(
  onSubmit = vi.fn(),
  ntfyAuth: NtfyAuthView = { type: 'none', username: '', secretSet: false, fromEnv: false },
  envLocked: EnvLockableSetting[] = []
) {
  render(
    <MantineProvider>
      <SettingsForm
        initialNtfyServerAddress="https://ntfy.example"
        initialCheckInterval={15}
        initialDefaultNtfyTopic="rss"
        initialNtfyAuth={ntfyAuth}
        envLocked={envLocked}
        onSubmit={onSubmit}
      />
    </MantineProvider>
  );
  return onSubmit;
}

describe('SettingsForm', () => {
  it('renders initial values', () => {
    renderForm();
    expect(screen.getByRole("textbox", { name: /^Server address/i })).toHaveValue('https://ntfy.example');
    expect(screen.getByRole("textbox", { name: /^Default topic/i })).toHaveValue('rss');
  });

  it('shows a validation error when the topic is empty', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByRole("textbox", { name: /^Default topic/i }), { target: { value: '' } });
    fireEvent.submit(screen.getByRole("textbox", { name: /^Default topic/i }).closest('form')!);
    await waitFor(() => expect(screen.getByText('Default ntfy topic is required')).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('disables fields set by environment variables', () => {
    renderForm(vi.fn(), { type: 'token', username: '', secretSet: true, fromEnv: true }, ['ntfyServerAddress', 'checkIntervalMinutes']);
    expect(screen.getByRole('textbox', { name: /^Server address/i })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: /^Default topic/i })).not.toBeDisabled();
    expect(screen.getByPlaceholderText(/saved/)).toBeDisabled();
    expect(screen.getAllByText('Environment').length).toBeGreaterThanOrEqual(3);
  });

  it('leaves fields editable when nothing comes from the environment', () => {
    renderForm(vi.fn(), { type: 'token', username: '', secretSet: true, fromEnv: false });
    expect(screen.getByRole('textbox', { name: /^Server address/i })).not.toBeDisabled();
    expect(screen.getByPlaceholderText(/saved/)).not.toBeDisabled();
    expect(screen.queryByText('Environment')).toBeNull();
  });
});
