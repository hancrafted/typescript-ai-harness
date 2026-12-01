import type { Integration } from '../../types';
import { vitestBuildConfig, vitestConfig, vitestSetup, vitestSlowConfig } from './template';

export const vitest: Integration = {
  id: 'vitest',
  label: 'vitest — testing',
  devDependencies: ['vitest', '@vitest/coverage-v8', 'vite'],

  plan() {
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      { kind: 'writeFile', path: 'vitest.setup.ts', contents: vitestSetup(), overwrite: true },
      { kind: 'writeFile', path: 'vitest.config.ts', contents: vitestConfig(), overwrite: true },
      { kind: 'writeFile', path: 'vitest.slow.config.ts', contents: vitestSlowConfig(), overwrite: true },
      { kind: 'writeFile', path: 'vitest.build.config.ts', contents: vitestBuildConfig(), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { test: 'vitest run', 'test:watch': 'vitest watch' } } },
      { kind: 'appendLines', path: '.gitignore', lines: ['coverage/'] },
    ];
  },
};
