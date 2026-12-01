import { spawnSync } from 'node:child_process';

import { gitEnv } from './git-env';

export function git(cwd: string, args: string[]): string | undefined {
  const result = spawnSync('git', args, { cwd, env: gitEnv(), encoding: 'utf8' });
  const out = (result.stdout ?? '').trim();
  return result.status === 0 && out ? out : undefined;
}

export function isInsideGitWorkTree(cwd: string): boolean {
  return git(cwd, ['rev-parse', '--is-inside-work-tree']) === 'true';
}
