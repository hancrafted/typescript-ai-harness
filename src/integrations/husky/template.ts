import { applyManagedBlock } from '../../managed-block';
import type { HuskyHook, IntegrationId } from '../../types';
import { DRIVE_GUARD } from '../skills/template';

/**
 * `verify` (pre-push, and the command the AI runs while working): full-repo
 * checks, no mutation. Composed only from the selected Integrations (ADR-0007);
 * `tsc --noEmit` always runs.
 */
export function verifyScript(selected: IntegrationId[]): string {
  const parts: string[] = [];
  if (selected.includes('archgate')) parts.push('archgate check');
  if (selected.includes('markdown-harness')) parts.push('npm run check:docs');
  if (selected.includes('oxlint')) parts.push('oxlint --type-aware .');
  if (selected.includes('oxfmt')) parts.push('oxfmt --check .');
  parts.push('tsc --noEmit');
  if (selected.includes('vitest')) parts.push('vitest run');
  if (selected.includes('knip')) parts.push('knip');
  return parts.join(' && ');
}

/**
 * `verify:commit` (pre-commit): staged autofix via lint-staged, then full-repo
 * correctness. `tsc --noEmit` runs here too — every commit must be provably
 * green because git history is project memory (ADR-0007).
 */
export function verifyCommitScript(selected: IntegrationId[]): string {
  const parts: string[] = ['lint-staged'];
  if (selected.includes('archgate')) parts.push('archgate check');
  if (selected.includes('markdown-harness')) parts.push('npm run check:docs');
  parts.push('tsc --noEmit');
  if (selected.includes('vitest')) parts.push('vitest run');
  return parts.join(' && ');
}

const q = (command: string): string => `"${command}"`;

/**
 * `.lintstagedrc.json` — staged-only autofix commands, oxfmt-clean JSON. Only
 * fast tools run here: oxlint without type-aware rules (those run once in
 * `verify`) and oxfmt. oxlint --fix runs before oxfmt so formatting wins.
 */
export function lintStagedConfig(selected: IntegrationId[]): string {
  const tsFixers: string[] = [];
  if (selected.includes('oxlint')) tsFixers.push('oxlint --fix');
  if (selected.includes('oxfmt')) tsFixers.push('oxfmt --write --no-error-on-unmatched-pattern');
  const entries: string[] = [];
  if (tsFixers.length) entries.push(`"*.ts": [${tsFixers.map(q).join(', ')}]`);
  if (selected.includes('oxfmt')) {
    entries.push('"*.{js,mjs,cjs,json,md,yml,yaml}": ["oxfmt --write --no-error-on-unmatched-pattern"]');
  }
  if (!entries.length) return '{}\n';
  return `{\n${entries.map((entry) => `  ${entry}`).join(',\n')}\n}\n`;
}

/** The `.husky/pre-commit` text: drive's guard line sits in a managed block (drive finds it and leaves the file alone), then the fast lane. */
function preCommitHook(selected: IntegrationId[]): string {
  const verify = 'npm run verify:commit\n';
  if (!selected.includes('skills')) return verify;
  return `${applyManagedBlock(undefined, { body: DRIVE_GUARD, comment: 'hash', name: 'drive' })}${verify}`;
}

/** Body written to each `.husky/<hook>` file. */
export function hookBody(hook: HuskyHook, selected: IntegrationId[]): string {
  return hook === 'pre-commit' ? preCommitHook(selected) : 'npm run verify\n';
}
