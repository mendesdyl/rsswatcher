import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { SettingsForm } from '../SettingsForm';
import type { NtfyAuthView } from '../../../../shared/types';

function renderForm(onSubmit = vi.fn(), ntfyAuth: NtfyAuthView = { type: 'none', username: '', secretSet: false, fromEnv: false }) {
  render(
    <MantineProvider>
      <SettingsForm
        initialNtfyServerAddress="https://ntfy.example"
        initialCheckInterval={15}
        initialDefaultNtfyTopic="rss"
        initialNtfyAuth={ntfyAuth}
        onSubmit={onSubmit}
      />
    </MantineProvider>
  );
  return onSubmit;
}

describe('SettingsForm', () => {
  it('renders initial values', () => {
    renderForm();
    expect(screen.getByRole("textbox", { name: /^Server Address/ })).toHaveValue('https://ntfy.example');
    expect(screen.getByRole("textbox", { name: /^Default Topic/ })).toHaveValue('rss');
  });

  it('shows a validation error when the topic is empty', async () => {
    const onSubmit = renderForm();
    fireEvent.change(screen.getByRole("textbox", { name: /^Default Topic/ }), { target: { value: '' } });
    fireEvent.submit(screen.getByRole("textbox", { name: /^Default Topic/ }).closest('form')!);
    await waitFor(() => expect(screen.getByText('Default ntfy topic is required')).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
