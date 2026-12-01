import { multiselect } from '@clack/prompts';

import { orExit } from '../../prompt-util';
import type { Action, HuskyChoice, HuskyHook, Integration } from '../../types';
import { hookBlocks, lintStagedConfig } from './template';

const HOOK_OPTIONS: { value: HuskyHook; label: string; hint: string }[] = [
  { value: 'pre-commit', label: 'pre-commit', hint: 'verify commit — autofix staged + checks' },
  { value: 'pre-push', label: 'pre-push', hint: 'verify push — full checks, slow lane for the branch' },
];

const DEFAULT_HOOKS: HuskyHook[] = ['pre-commit', 'pre-push'];

export const husky: Integration = {
  id: 'husky',
  label: 'husky — git hooks + commit verification',
  devDependencies: ['husky', 'lint-staged'],

  recommended(): HuskyChoice {
    return { hooks: DEFAULT_HOOKS };
  },

  async promptSubOptions(): Promise<HuskyChoice> {
    const hooks = orExit(
      await multiselect({
        message: 'husky: which git hooks?',
        options: HOOK_OPTIONS,
        initialValues: DEFAULT_HOOKS,
        required: false,
      }),
    );
    return { hooks };
  },

  plan(ctx, choice) {
    const hooks = (choice as HuskyChoice | undefined)?.hooks ?? DEFAULT_HOOKS;
    const actions: Action[] = [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      {
        kind: 'mergePackageJson',
        patch: {
          scripts: { prepare: 'husky' },
        },
      },
      { kind: 'writeFile', path: '.lintstagedrc.json', contents: lintStagedConfig(ctx.selected), overwrite: true },
    ];
    for (const hook of hooks) {
      for (const block of hookBlocks(hook, ctx.selected)) {
        actions.push({ kind: 'managedBlock', path: `.husky/${hook}`, comment: 'hash', ...block });
      }
    }
    actions.push({ kind: 'runCommand', command: 'npx', args: ['husky'] });
    return actions;
  },
};
