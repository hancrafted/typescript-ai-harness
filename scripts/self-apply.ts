import { projectRootOf } from '../src/bundle';
import { detect } from '../src/detect';
import { run } from '../src/run';
import type { Exec } from '../src/types';

const repoRoot = projectRootOf(import.meta.url);

const noInstallExec: Exec = async (command, args) => {
  console.log(`skip   ${command} ${args.join(' ')} (self-apply installs no deps)`);
};

const { actions } = await run(
  { integrations: ['archgate'], archgate: { packs: ['hmod'] } },
  {
    cwd: repoRoot,
    exec: noInstallExec,
    yes: true,
    detect: async (cwd) => ({ ...(await detect(cwd)), existing: [] }),
    log: (message) => console.log(message),
  },
);

console.log(
  `✓ self-apply: applied ${actions.length} action(s) — Core bundle written from the committed asset. ` +
    'Verify with `git diff -- .archgate .claude/rules` (a clean diff is the pass).',
);
