import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { MantineProvider } from '@mantine/core';
import { Notifications } from '@mantine/notifications';

// Mantine renders one fixed container per screen position, even with no toasts.
// If they take clicks or stretch, they invisibly cover the page (this broke Sign out).
describe('toast containers', () => {
  let style: HTMLStyleElement;
  beforeEach(() => {
    style = document.createElement('style');
    style.textContent = fs.readFileSync(path.resolve('client/src/styles.css'), 'utf8');
    document.head.append(style);
    render(<MantineProvider><Notifications position="top-right" classNames={{ root: 'rw-toasts' }} /></MantineProvider>);
  });
  afterEach(() => style.remove());

  const containers = () => [...document.querySelectorAll<HTMLElement>('.rw-toasts')];

  it('let clicks through to the page', () => {
    expect(containers()).toHaveLength(6);
    for (const el of containers()) {
      expect(getComputedStyle(el).pointerEvents, el.dataset.position).toBe('none');
    }
  });

  it('only offset the top positions, so bottom ones do not stretch', () => {
    for (const el of containers()) {
      const top = getComputedStyle(el).top;
      if (el.dataset.position!.startsWith('top')) expect(top).toBe('76px');
      else expect(top, el.dataset.position).not.toBe('76px');
    }
  });
});
