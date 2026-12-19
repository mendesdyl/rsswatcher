import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  resolve: {
    alias: {
      shared: path.resolve(__dirname, 'shared'),
    },
  },
  test: {
    environment: 'node',
    environmentMatchGlobs: [['client/**', 'jsdom']],
    setupFiles: ['./vitest.setup.ts'],
    include: ['server/**/*.test.ts', 'client/**/*.test.{ts,tsx}', 'shared/**/*.test.ts'],
  },
})
