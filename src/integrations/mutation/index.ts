import { HARNESS_VERSION } from '../../harness-config';
import type { Action, Integration } from '../../types';
import { FALLOW_VERSION } from '../fallow/template';
import { VERIFY_PACKAGE } from '../verify';
import { MUTATION_RUNNER_CONFIG, mutationRunnerConfig } from './template';

export const TYPE_AWARE_PACKAGE = 'fallow-type-aware';

/**
 * Mutation testing through fallow, behind one `test:mutation` script so the tool can change later. The script
 * is the advisory pre-push run (the `verify push` plan calls it); the nightly workflow runs the same command
 * as a hard gate. fallow filters mutants that do not compile through `fallow-type-aware` (it must match the
 * version of fallow), and it resolves `vite` from the project, so `vite` is a direct dependency.
 */
export const mutation: Integration = {
  id: 'mutation',
  label: 'mutation — mutation testing (advisory at pre-push, hard gate nightly)',
  devDependencies: [
    `fallow@${FALLOW_VERSION}`,
    `${TYPE_AWARE_PACKAGE}@${FALLOW_VERSION}`,
    `${VERIFY_PACKAGE}@${HARNESS_VERSION}`,
    'vite',
  ],

  plan(ctx) {
    const runnerConfig: Action[] = ctx.selected.includes('vitest')
      ? [{ kind: 'writeFile', path: MUTATION_RUNNER_CONFIG, contents: mutationRunnerConfig(), overwrite: true }]
      : [];
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      ...runnerConfig,
      { kind: 'appendLines', path: '.gitignore', lines: ['.fallow/'] },
      { kind: 'mergePackageJson', patch: { scripts: { 'test:mutation': 'typescript-ai-harness mutation' } } },
    ];
  },
};
