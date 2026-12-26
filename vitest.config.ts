import path from 'node:path'
import { defineConfig } from 'vitest/config'

const source = (name: string) =>
  path.resolve(import.meta.dirname, `packages/${name}/src/index.ts`)

export default defineConfig({
  resolve: {
    alias: {
      '@yaml-as-code/core': source('core'),
      '@yaml-as-code/typescript': source('typescript'),
    },
  },
  test: { include: ['packages/*/tests/**/*.test.ts'] },
})
