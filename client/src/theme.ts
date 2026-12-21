import { createTheme, MantineColorsTuple } from '@mantine/core';

/** Feed orange, from the RSS icon. Used only for signal: brand mark, active tab, sent items, primary actions. */
const beacon: MantineColorsTuple = [
  '#fff4eb', '#ffe6d3', '#ffcba5', '#ffad72', '#fd9447',
  '#fb842b', '#f2711c', '#d65e0e', '#bf520a', '#a64503',
];

/** Cool slate for dark mode surfaces (Mantine's `dark` scale: 0 = text, 7 = page). */
const slate: MantineColorsTuple = [
  '#d5dbe4', '#aeb7c4', '#8590a0', '#5d6878', '#3a4250',
  '#2a313c', '#1e242d', '#161b22', '#11151b', '#0c0f14',
];

export const theme = createTheme({
  primaryColor: 'beacon',
  primaryShade: { light: 8, dark: 6 },
  autoContrast: true,
  luminanceThreshold: 0.3,
  colors: { beacon, dark: slate },
  fontFamily: "'Instrument Sans Variable', 'Instrument Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
  headings: {
    fontFamily: "'Instrument Sans Variable', 'Instrument Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
    fontWeight: '620',
  },
  defaultRadius: 'md',
  cursorType: 'pointer',
  components: {
    Tooltip: { defaultProps: { withArrow: true, openDelay: 150, multiline: true, maw: 360 } },
    Paper: { defaultProps: { radius: 'lg' } },
    Modal: { defaultProps: { radius: 'lg', centered: true } },
  },
});
