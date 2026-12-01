import type { Integration } from '../../types';
import { ciWorkflow } from './ci';
import { nightlyWorkflow } from './nightly';
import { HARNESS_DEPENDENCY } from './steps';

export const githubCi: Integration = {
  id: 'github-ci',
  label: 'github-ci — CI and nightly workflows (GitHub Actions)',
  devDependencies: [HARNESS_DEPENDENCY],

  plan(ctx) {
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      { kind: 'writeFile', path: '.github/workflows/ci.yml', contents: ciWorkflow(ctx), overwrite: true },
      { kind: 'writeFile', path: '.github/workflows/nightly.yml', contents: nightlyWorkflow(ctx), overwrite: true },
    ];
  },
};
