import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/*.slow.test.ts'],
    exclude: [...configDefaults.exclude, '.agents/**', '.claude/**', '.worktrees/**', 'assets/**'],
    testTimeout: 30_000,
  },
});
