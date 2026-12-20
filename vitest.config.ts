import path from 'node:path'
import { defineConfig } from 'vitest/config'

const alias = {
  '@tests': path.resolve(import.meta.dirname, 'tests'),
  '@': path.resolve(import.meta.dirname, 'src'),
  '@core': path.resolve(import.meta.dirname, 'src/modules/core'),
  '@orders': path.resolve(import.meta.dirname, 'src/modules/orders'),
  '@users': path.resolve(import.meta.dirname, 'src/modules/users'),
}

export default defineConfig({
  test: {
    projects: [
      {
        resolve: { alias },
        test: {
          name: 'unit',
          include: ['tests/unit/**/*.test.ts', 'generator/tests/**/*.test.ts'],
          setupFiles: ['reflect-metadata'],
        },
      },
      {
        resolve: { alias },
        test: {
          name: 'integration',
          include: ['tests/integration/**/*.test.ts'],
          setupFiles: ['reflect-metadata'],
          // One in-memory database per test file; the files run in parallel.
          testTimeout: 30_000,
          // Starting a database in a hook is slow when the files run together.
          hookTimeout: 30_000,
        },
      },
    ],
  },
})
