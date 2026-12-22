import { MantineProvider } from '@mantine/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { FeedConfig } from 'shared/types';
import { FeedForm } from '../FeedForm';

const feeds: FeedConfig[] = [{ url: 'https://example.com/feed.xml', title: 'Example', keywords: ['news'] }];

describe('FeedForm keywords tooltip', () => {
  it('shows the keyword rules only while the keywords box has focus', async () => {
    render(
      <MantineProvider>
        <FeedForm initialFeeds={feeds} onSubmit={vi.fn()} />
      </MantineProvider>,
    );
    const input = screen.getByRole('textbox', { name: 'Keywords' });
    expect(screen.queryByRole('tooltip')).toBeNull();

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'rel' } });
    expect((await screen.findByRole('tooltip')).textContent).toBe(
      'Keywords match item titles and content, ignoring case. * matches every item. A feed with no keywords never notifies.',
    );

    fireEvent.blur(input);
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });
});
