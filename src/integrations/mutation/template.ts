import { RUNNER_CONFIG } from '../../mutation/invocation';

export const MUTATION_RUNNER_CONFIG = RUNNER_CONFIG;

/**
 * The Vitest config of the mutation runs: the fast config with a longer test timeout. Mutants run beside each
 * other, so a test that passes alone can run slow; a timeout there would kill a mutant for the wrong reason.
 */
export function mutationRunnerConfig(): string {
  return `import { defineConfig, mergeConfig } from 'vitest/config';

import base from './vitest.config';

export default mergeConfig(base, defineConfig({ test: { testTimeout: 30_000 } }));
`;
}
