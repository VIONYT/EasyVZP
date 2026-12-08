import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    fileParallelism: false,
    include: [
      'apps/*/test/**/*.test.ts',
      'packages/*/test/**/*.test.ts',
      'catalog/scripts/*.test.mjs',
      'docs/*.test.mjs',
    ],
  },
});
