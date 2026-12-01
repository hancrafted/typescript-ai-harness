import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { processIsAlive, withLock, type Holder, type LockTiming } from './lock';

export const TEST_LOCK_TIMING: LockTiming = {
  pollMilliseconds: 1_000,
  timeoutMilliseconds: 15 * 60 * 1000,
  heartbeatMilliseconds: 5_000,
  staleMilliseconds: 60_000,
};

/**
 * Where the test lock lives: in the git common directory, which every worktree of the
 * repository shares, so agents in different worktrees queue on the same lock. Outside
 * git it falls back to a folder in the temp directory keyed by the project path.
 */
export function testLockPath(root: string, gitCommonDir: string | null): string {
  if (gitCommonDir !== null) return path.join(gitCommonDir, 'harness-locks', 'test.lock');
  const key = createHash('sha1').update(root).digest('hex').slice(0, 12);
  return path.join(tmpdir(), 'typescript-ai-harness-locks', key, 'test.lock');
}

function age(since: string, now: number): string {
  const seconds = Math.max(Math.round((now - new Date(since).getTime()) / 1000), 0);
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
}

export function waitingLine(holder: Holder | null, now: number): string {
  if (holder === null) return 'test lock: waiting for another test run to finish';
  const branch = holder.branch || 'a detached HEAD';
  return `test lock: waiting for ${branch} (pid ${holder.pid}, holding for ${age(holder.since, now)}) to finish its tests`;
}

export interface TestLockOptions {
  lock: string;
  branch: string;
  timing?: LockTiming;
  log: (line: string) => void;
}

/** Real-clock `withLock` for the test suites of the machine's agents. */
export function withTestLock(options: TestLockOptions, fn: () => Promise<void>): Promise<void> {
  const ports = {
    isAlive: processIsAlive,
    now: () => Date.now(),
    sleep: (milliseconds: number) => sleep(milliseconds),
  };
  return withLock(
    options.lock,
    {
      timing: options.timing ?? TEST_LOCK_TIMING,
      ports,
      branch: options.branch,
      onWait: (holder) => options.log(waitingLine(holder, ports.now())),
    },
    fn,
  );
}
