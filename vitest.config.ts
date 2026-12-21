import { defineConfig } from 'vitest/config'
import path from 'path'

export default defineConfig({
  // Components are rendered to markup in a few tests; Next itself compiles JSX its own way.
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
    },
  },
})
