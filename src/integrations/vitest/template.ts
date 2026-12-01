import { HARNESS_IGNORES } from '../oxlint/template';

/**
 * Minimal Vitest 5 config. Explicit imports (no `globals: true`) keep the
 * target's tsconfig types clean. Installed skills, agent state and worktree
 * checkouts never hold tests of the project, so they are excluded.
 */
export function vitestConfig(): string {
  const excluded = HARNESS_IGNORES.map((glob) => `'${glob}'`).join(', ');
  return `import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/*.{test,spec}.ts'],
    exclude: [...configDefaults.exclude, ${excluded}],
    coverage: {
      provider: 'v8',
    },
  },
});
`;
}
