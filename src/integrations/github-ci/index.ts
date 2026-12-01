import type { Integration } from '../../types';
import { ciWorkflow } from './ci';
import { nightlyWorkflow } from './nightly';
import { HARNESS_DEPENDENCY } from './steps';

/**
 * GitHub CI of the Target: `ci.yml` (static, unit, build, gate) and `nightly.yml` (slow lane, test budget, an
 * issue on failure). The workflows call the `verify` plans of the harness package, so the package is a
 * devDependency here even when the verify Integration is not selected. Tool-owned: rewritten on each run.
 */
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
