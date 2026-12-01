import { HARNESS_IGNORES } from '../oxlint/template';

const LANE_GLOBS = ['**/*.slow.test.ts', '**/*.build.test.ts'];
const PRINT_WIDTH = 120;

function excludeList(globs: string[]): string {
  const entries = globs.map((glob) => `'${glob}'`);
  const oneLine = `    exclude: [...configDefaults.exclude, ${entries.join(', ')}],`;
  if (oneLine.length <= PRINT_WIDTH) return oneLine;
  return `    exclude: [\n      ...configDefaults.exclude,\n${entries.map((entry) => `      ${entry},`).join('\n')}\n    ],`;
}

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

export function vitestBuildConfig(): string {
  return `import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['**/*.build.test.ts'],
${excludeList(HARNESS_IGNORES)}
    testTimeout: 30_000,
  },
});
`;
}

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
