import type { Integration } from '../../types';
import { oxfmtConfig } from './template';

/** oxfmt formats with import sorting. No sub-options. Adds `format` / `format:check` scripts. */
export const oxfmt: Integration = {
  id: 'oxfmt',
  label: 'oxfmt — formatting with import sorting',
  devDependencies: ['oxfmt'],

  plan(ctx) {
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      { kind: 'writeFile', path: '.oxfmtrc.json', contents: oxfmtConfig(ctx.selected), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { format: 'oxfmt .', 'format:check': 'oxfmt --check .' } } },
    ];
  },
};
