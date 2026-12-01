import { applyManagedBlock } from '../../managed-block';
import type { HuskyHook, IntegrationId } from '../../types';
import { DRIVE_GUARD } from '../skills/template';

const q = (command: string): string => `"${command}"`;

/**
 * `.lintstagedrc.json` — staged-only autofix commands, oxfmt-clean JSON. Only
 * fast tools run here: oxlint without type-aware rules (those run once in
 * `verify`) and oxfmt. oxlint --fix runs before oxfmt so formatting wins.
 */
export function lintStagedConfig(selected: IntegrationId[]): string {
  const tsFixers: string[] = [];
  if (selected.includes('oxlint')) tsFixers.push('oxlint --fix --no-error-on-unmatched-pattern');
  if (selected.includes('oxfmt')) tsFixers.push('oxfmt --write --no-error-on-unmatched-pattern');
  const entries: string[] = [];
  if (tsFixers.length) entries.push(`"*.ts": [${tsFixers.map(q).join(', ')}]`);
  if (selected.includes('oxfmt')) {
    entries.push('"*.{js,mjs,cjs,json,md,yml,yaml}": ["oxfmt --write --no-error-on-unmatched-pattern"]');
  }
  if (!entries.length) return '{}\n';
  return `{\n${entries.map((entry) => `  ${entry}`).join(',\n')}\n}\n`;
}

/** The hook commands: the `verify` plans when selected, else the bare minimum a hook can still guarantee. */
const COMMANDS: Record<HuskyHook, { withVerify: string; without: string }> = {
  'pre-commit': { withVerify: 'npm run -s verify:commit\n', without: 'npx lint-staged\n' },
  'pre-push': { withVerify: 'npm run -s verify:push\n', without: 'npx tsc --noEmit\n' },
};

function hookCommand(hook: HuskyHook, selected: IntegrationId[]): string {
  const { withVerify, without } = COMMANDS[hook];
  return selected.includes('verify') ? withVerify : without;
}

/** The `.husky/pre-commit` text: drive's guard line sits in a managed block (drive finds it and leaves the file alone), then the fast plan. */
function preCommitHook(selected: IntegrationId[]): string {
  const verify = hookCommand('pre-commit', selected);
  if (!selected.includes('skills')) return verify;
  return `${applyManagedBlock(undefined, { body: DRIVE_GUARD, comment: 'hash', name: 'drive' })}${verify}`;
}

/** Body written to each `.husky/<hook>` file. */
export function hookBody(hook: HuskyHook, selected: IntegrationId[]): string {
  return hook === 'pre-commit' ? preCommitHook(selected) : hookCommand(hook, selected);
}
