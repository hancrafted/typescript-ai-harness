import { HARNESS_VERSION } from '../../harness-config';
import type { Integration } from '../../types';

export const VERIFY_PACKAGE = '@hancrafted/typescript-ai-harness';

/**
 * The local CI for several agents on one machine. No verify source is copied into the Target:
 * the harness package is a devDependency and the scripts call its `verify` subcommand, which
 * holds the plans, the test lock, the preflight and the lanes. The scripts exist even when a
 * tool is not selected; a Step whose tool or script is missing is skipped by name.
 */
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
