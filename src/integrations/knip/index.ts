import type { Integration } from '../../types';
import { knipConfig } from './template';

export const knip: Integration = {
  id: 'knip',
  label: 'knip — unused files, deps & exports',
  devDependencies: ['knip'],

  plan(ctx) {
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      { kind: 'writeFile', path: 'knip.json', contents: knipConfig(ctx.selected), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { knip: 'knip' } } },
    ];
  },
};
