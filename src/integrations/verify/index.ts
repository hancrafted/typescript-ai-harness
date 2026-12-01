import { HARNESS_VERSION } from '../../harness-config';
import type { Integration } from '../../types';

export const VERIFY_PACKAGE = '@hancrafted/typescript-ai-harness';

export const verify: Integration = {
  id: 'verify',
  label: 'verify — local CI plans (quick, commit, verify, push) with a test lock',
  devDependencies: [`${VERIFY_PACKAGE}@${HARNESS_VERSION}`],

  plan() {
    const command = 'typescript-ai-harness verify';
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      {
        kind: 'mergePackageJson',
        patch: {
          scripts: {
            verify: `${command} verify`,
            'verify:quick': `${command} quick`,
            'verify:commit': `${command} commit`,
            'verify:push': `${command} push`,
          },
        },
      },
    ];
  },
};
