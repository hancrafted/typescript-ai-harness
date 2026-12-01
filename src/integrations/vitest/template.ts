import { REPOSITORY_VARIABLES } from '../../git-env';
import { HARNESS_IGNORES } from '../oxlint/template';

const LANE_GLOBS = ['**/*.slow.test.ts', '**/*.build.test.ts'];
const PRINT_WIDTH = 120;

function excludeList(globs: string[]): string {
  const entries = globs.map((glob) => `'${glob}'`);
  const oneLine = `    exclude: [...configDefaults.exclude, ${entries.join(', ')}],`;
  if (oneLine.length <= PRINT_WIDTH) return oneLine;
  return `    exclude: [\n      ...configDefaults.exclude,\n${entries.map((entry) => `      ${entry},`).join('\n')}\n    ],`;
}

export function vitestSetup(): string {
  const names = REPOSITORY_VARIABLES.map((name) => `  '${name}',`).join('\n');
  const runtime = 'globalThis as unknown as { process: { env: Record<string, string | undefined> } }';
  return `const REPOSITORY_VARIABLES = [\n${names}\n];\n\nconst { env } = (${runtime}).process;\n\nfor (const name of REPOSITORY_VARIABLES) delete env[name];\n`;
}

export function vitestSlowConfig(): string {
  return `import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    setupFiles: ['./vitest.setup.ts'],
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
    setupFiles: ['./vitest.setup.ts'],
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
    setupFiles: ['./vitest.setup.ts'],
    include: ['**/*.{test,spec}.ts'],
${excludeList([...HARNESS_IGNORES, ...LANE_GLOBS])}
    coverage: {
      provider: 'v8',
    },
  },
});
`;
}
