import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/*.{test,spec}.ts'],
    exclude: [
      ...configDefaults.exclude,
      '.agents/**',
      '.claude/**',
      '.worktrees/**',
      'assets/**',
      '**/*.slow.test.ts',
      '**/*.build.test.ts',
    ],
    coverage: {
      provider: 'v8',
    },
  },
});
