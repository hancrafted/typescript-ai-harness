import { execFileSync } from 'node:child_process';

import { gitEnv } from './git-env';

const IDENTITY = ['-c', 'user.name=harness-test', '-c', 'user.email=harness-test@example.com'];

export function runGit(cwd: string, ...args: string[]): string {
  return execFileSync('git', [...IDENTITY, ...args], {
    cwd,
    encoding: 'utf8',
    env: gitEnv(),
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}
