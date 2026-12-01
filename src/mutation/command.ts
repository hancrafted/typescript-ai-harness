import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

import { currentBranch, gitCommonDir, readChanges } from '../verify/git-facts';
import { readConfig } from '../verify/read-config';
import { harnessLockPath, TEST_LOCK_TIMING, withTestLock } from '../verify/test-lock';
import type { VerifyConfig } from '../verify/types';
import { cacheDirectory, invocation, outcome, RUNNER_CONFIG, type MutationMode } from './invocation';

export interface MutationIo {
  cwd: string;
  env: NodeJS.ProcessEnv;
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

const USAGE = 'usage: typescript-ai-harness mutation [--gate]';

/** fallow's launcher is a Node script, so it runs through Node on every OS with no shell. */
const fallowLauncher = (cwd: string): string => path.join(cwd, 'node_modules', 'fallow', 'bin', 'fallow');

function runFallow(args: string[], env: NodeJS.ProcessEnv, io: MutationIo): Promise<number> {
  const launcher = fallowLauncher(io.cwd);
  if (!existsSync(launcher)) return Promise.reject(new Error('fallow is not installed: run npm install'));
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [launcher, ...args], { cwd: io.cwd, env, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (chunk: Buffer) => io.stdout(chunk.toString('utf8')));
    child.stderr.on('data', (chunk: Buffer) => io.stderr(chunk.toString('utf8')));
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

function fallowEnv(io: MutationIo, cache: string | null): NodeJS.ProcessEnv {
  if (cache === null) return io.env;
  mkdirSync(cache, { recursive: true });
  return { ...io.env, FALLOW_CACHE_DIR: cache };
}

function mergeBaseOf(config: VerifyConfig, io: MutationIo): string | null {
  const changes = readChanges({ name: 'push', cwd: io.cwd, baseBranch: config.baseBranch, pushStdin: '' });
  return changes.mergeBase ?? null;
}

/** A CI runner is not shared with other agents, so it needs no lock. */
function underLock<T>(waitMilliseconds: number, io: MutationIo, fn: () => Promise<T>): Promise<T> {
  if (io.env.CI) return fn();
  const lock = harnessLockPath(io.cwd, gitCommonDir(io.cwd), 'mutation');
  const timing = { ...TEST_LOCK_TIMING, timeoutMilliseconds: waitMilliseconds };
  const options = { lock, branch: currentBranch(io.cwd), timing, kind: 'mutation' as const };
  return withTestLock({ ...options, log: (line) => io.stderr(`${line}\n`) }, fn);
}

async function execute(mode: MutationMode, io: MutationIo): Promise<number> {
  const config = readConfig(io.cwd);
  const run = invocation(mode, config.mutation, {
    mergeBase: mode === 'advisory' ? mergeBaseOf(config, io) : null,
    hasRunnerConfig: existsSync(path.join(io.cwd, RUNNER_CONFIG)),
  });
  for (const note of run.notes) io.stdout(`${note}\n`);
  const cache = cacheDirectory(gitCommonDir(io.cwd), Boolean(io.env.CI));
  const code = await underLock(run.lockWaitMilliseconds, io, () => runFallow(run.args, fallowEnv(io, cache), io));
  const result = outcome(mode, config.mutation, code);
  io.stdout(`${result.line}\n`);
  return result.code;
}

/**
 * `typescript-ai-harness mutation [--gate]`: mutation testing through fallow. Without `--gate` it is the advisory
 * pre-push run on the changed code: it holds the mutation lock, shares one cache between the worktrees of the
 * repository, stops at the time cap and never blocks. With `--gate` it is the nightly run: the whole codebase,
 * and exit code 1 under the score threshold. Returns the exit code.
 */
export async function mutationCommand(args: readonly string[], io: MutationIo): Promise<number> {
  const unknown = args.filter((arg) => arg !== '--gate');
  if (unknown.length > 0) {
    io.stderr(`${USAGE}\n`);
    return 2;
  }
  const mode: MutationMode = args.includes('--gate') ? 'gate' : 'advisory';
  try {
    return await execute(mode, io);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    io.stderr(`✖ mutation${mode === 'advisory' ? ' (advisory): not run' : ' gate'}: ${message}\n`);
    return mode === 'advisory' ? 0 : 1;
  }
}
