import { HARNESS_IGNORES } from '../oxlint/template';

const LANE_GLOBS = ['**/*.slow.test.ts', '**/*.build.test.ts'];
const PRINT_WIDTH = 120;

/** An `exclude` array in the layout oxfmt keeps: one line when it fits, else one entry per line. */
function excludeList(globs: string[]): string {
  const entries = globs.map((glob) => `'${glob}'`);
  const oneLine = `    exclude: [...configDefaults.exclude, ${entries.join(', ')}],`;
  if (oneLine.length <= PRINT_WIDTH) return oneLine;
  return `    exclude: [\n      ...configDefaults.exclude,\n${entries.map((entry) => `      ${entry},`).join('\n')}\n    ],`;
}

/**
 * The slow lane (HTEST-003): `*.slow.test.ts` only. The `verify push` plan runs it for the
 * code changed since the merge-base with the default branch.
 */
export function vitestSlowConfig(): string {
  return `import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/*.slow.test.ts'],
${excludeList(HARNESS_IGNORES)}
    testTimeout: 30_000,
  },
});
`;
}

/**
 * Minimal Vitest 5 config. Explicit imports (no `globals: true`) keep the
 * target's tsconfig types clean. Installed skills, agent state and worktree
 * checkouts never hold tests of the project, so they are excluded; so are the
 * slow and build lanes, which `verify` runs apart from the fast suite.
 */
export function vitestConfig(): string {
  return `import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/*.{test,spec}.ts'],
${excludeList([...HARNESS_IGNORES, ...LANE_GLOBS])}
    coverage: {
      provider: 'v8',
    },
  },
});
`;
}
