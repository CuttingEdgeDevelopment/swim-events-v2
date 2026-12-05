import { defineConfig } from 'vitest/config'

// Unit tests for the pure helpers in src/lib. They run in plain Node: no browser, no Astro.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
    // Dates are calendar days; run in an unusual zone so a local-time slip shows up in the tests.
    env: { TZ: 'Pacific/Auckland' },
  },
})
