import { spawnSync } from 'node:child_process';

import { gitEnv } from './git-env';
import type { Changes, PlanName } from './types';

interface GitRun {
  status: number | null;
  stdout: string;
  stderr: string;
}

function runGit(cwd: string, args: string[]): GitRun {
  const env = gitEnv();
  const run = spawnSync('git', args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  return {
    status: run.status,
    stdout: (run.stdout ?? '').trim(),
    stderr: (run.stderr ?? run.error?.message ?? '').trim(),
  };
}

function mustGit(cwd: string, args: string[], allowed: readonly number[] = [0]): GitRun {
  const run = runGit(cwd, args);
  if (run.status === null || !allowed.includes(run.status))
    throw new Error(`git ${args.join(' ')} failed: ${run.stderr}`);
  return run;
}

const lines = (text: string): string[] => (text === '' ? [] : text.split('\n'));

export function gitCommonDir(cwd: string): string | null {
  const run = runGit(cwd, ['rev-parse', '--path-format=absolute', '--git-common-dir']);
  return run.status === 0 ? run.stdout : null;
}

export function currentBranch(cwd: string): string {
  return runGit(cwd, ['branch', '--show-current']).stdout;
}

/** The default branch of the repository: origin's HEAD, else `init.defaultBranch`, else `main`. */
export function detectBaseBranch(cwd: string): string {
  const head = runGit(cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
  if (head.status === 0 && head.stdout !== '') return head.stdout.replace(/^origin\//, '');
  const configured = runGit(cwd, ['config', 'init.defaultBranch']);
  return configured.status === 0 && configured.stdout !== '' ? configured.stdout : 'main';
}

/** The remote-tracking branch when it exists, else the local one (a project without a remote). */
function baseRef(cwd: string, baseBranch: string): string | null {
  const candidates = [`origin/${baseBranch}`, baseBranch];
  return (
    candidates.find((ref) => runGit(cwd, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]).status === 0) ?? null
  );
}

function changesSinceBase(cwd: string, baseBranch: string): Required<Pick<Changes, 'mergeBase' | 'paths'>> {
  const ref = baseRef(cwd, baseBranch);
  if (ref === null) return { mergeBase: null, paths: [] };
  const base = mustGit(cwd, ['merge-base', 'HEAD', ref], [0, 1]);
  if (base.status === 1) return { mergeBase: null, paths: [] };
  return { mergeBase: base.stdout, paths: lines(mustGit(cwd, ['diff', '--name-only', base.stdout, 'HEAD']).stdout) };
}

/** The remote refs a pre-push hook is told about on stdin: `<local ref> <local sha> <remote ref> <remote sha>` per line. */
export function pushedRefsOf(stdin: string): string[] {
  return lines(stdin)
    .map((line) => line.trim().split(/\s+/)[2])
    .filter((ref): ref is string => ref !== undefined && ref !== '');
}

/** What git says about the change set of a plan. The commit plan reads the staged files, the push plan the branch since its merge-base. */
export interface ChangeRequest {
  name: PlanName;
  cwd: string;
  baseBranch: string;
  pushStdin: string;
}

export function readChanges({ name, cwd, baseBranch, pushStdin }: ChangeRequest): Changes {
  if (name === 'commit') return { paths: lines(mustGit(cwd, ['diff', '--cached', '--name-only']).stdout) };
  if (name === 'push') return { ...changesSinceBase(cwd, baseBranch), pushedRefs: pushedRefsOf(pushStdin) };
  return {};
}
