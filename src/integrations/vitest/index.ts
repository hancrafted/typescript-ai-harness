import type { Integration } from '../../types';
import { vitestConfig, vitestSlowConfig } from './template';

/**
 * Minimal vitest setup: `vitest.config.ts`, the slow-lane config, `test` / `test:watch` scripts, and a
 * `coverage/` gitignore entry. No sub-options in the MVP.
 */
export const vitest: Integration = {
  id: 'vitest',
  label: 'vitest — testing',
  // `vite` is direct: the mutation tool resolves it from the project, not through vitest.
  devDependencies: ['vitest', '@vitest/coverage-v8', 'vite'],

  plan() {
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      { kind: 'writeFile', path: 'vitest.config.ts', contents: vitestConfig(), overwrite: true },
      { kind: 'writeFile', path: 'vitest.slow.config.ts', contents: vitestSlowConfig(), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { test: 'vitest run', 'test:watch': 'vitest watch' } } },
      { kind: 'appendLines', path: '.gitignore', lines: ['coverage/'] },
    ];
  },
};
