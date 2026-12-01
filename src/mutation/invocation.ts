import path from 'node:path';

import type { MutationSettings } from '../verify/types';

/**
 * `advisory` is the pre-push run: the changed code, a time cap, no verdict on the score.
 * `gate` is the nightly run: the whole codebase, no cap, and a failure under the threshold.
 */
export type MutationMode = 'advisory' | 'gate';

/** The mutation-only Vitest config: the fast suite with a timeout that fits a loaded machine. */
export const RUNNER_CONFIG = 'vitest.mutation.config.ts';

/** What the run needs to know about the checkout; read from git and the disk by the command. */
export interface MutationFacts {
  /** Merge-base with the default branch; null when there is none. */
  mergeBase: string | null;
  hasRunnerConfig: boolean;
}

export interface Invocation {
  /** Arguments of `fallow`. */
  args: string[];
  notes: string[];
  /** How long the run waits for the mutation lock before it gives up. */
  lockWaitMilliseconds: number;
}

const GATE_LOCK_WAIT_MILLISECONDS = 60 * 60 * 1000;

function scopeArgs(mode: MutationMode, mergeBase: string | null): { args: string[]; notes: string[] } {
  if (mode === 'gate') return { args: ['--all'], notes: [] };
  if (mergeBase === null)
    return {
      args: ['--all'],
      notes: ['no merge-base with the default branch: mutating the whole codebase until the time cap'],
    };
  return { args: ['--base', mergeBase], notes: [] };
}

/**
 * The `fallow mutation` run for a mode. The type filter (`--type-aware --typecheck`) drops mutants that
 * do not compile, so they never count as survivors. `--allow-dirty` lets an agent push with local edits.
 */
export function invocation(mode: MutationMode, settings: MutationSettings, facts: MutationFacts): Invocation {
  const scope = scopeArgs(mode, facts.mergeBase);
  const args = ['mutation', ...scope.args, '--type-aware', '--typecheck', '--allow-dirty'];
  if (facts.hasRunnerConfig) args.push('--runner-config', RUNNER_CONFIG);
  if (mode === 'advisory') args.push('--time-budget', `${settings.timeBudgetSeconds}s`);
  if (mode === 'gate') args.push('--min-score', String(settings.minScore));
  return {
    args,
    notes: scope.notes,
    lockWaitMilliseconds: mode === 'advisory' ? settings.timeBudgetSeconds * 1000 : GATE_LOCK_WAIT_MILLISECONDS,
  };
}

export interface Outcome {
  code: number;
  line: string;
}

/**
 * The verdict of a finished run. The advisory run never blocks, not even when fallow itself fails, because an
 * agent must not hang on push; the nightly gate catches a broken tool. The gate fails under the threshold.
 */
export function outcome(mode: MutationMode, settings: MutationSettings, fallowCode: number): Outcome {
  if (mode === 'advisory') {
    const failed = fallowCode > 1;
    const state = failed ? `fallow failed with exit code ${fallowCode}` : 'done';
    return {
      code: 0,
      line: `${failed ? '✖' : '✔'} mutation (advisory): ${state}. It stops starting mutants after ${settings.timeBudgetSeconds} s and never blocks the push.`,
    };
  }
  if (fallowCode === 0) return { code: 0, line: `✔ mutation gate: the score is at or above ${settings.minScore}%` };
  if (fallowCode === 1) return { code: 1, line: `✖ mutation gate: the score is below ${settings.minScore}%` };
  return { code: 1, line: `✖ mutation gate: fallow failed with exit code ${fallowCode}` };
}

/**
 * Where fallow keeps its mutation cache. Worktrees of one repository share the git common directory, so a
 * cache there lets the second worktree reuse every mutant result of the first (the results are keyed by the
 * mutated code and the tests, not by the checkout path). A CI runner has one checkout and uses fallow's own
 * `.fallow/`, which the workflow restores; outside git there is nothing to share.
 */
export function cacheDirectory(gitCommonDir: string | null, ci: boolean): string | null {
  if (ci || gitCommonDir === null) return null;
  return path.join(gitCommonDir, 'harness-cache', 'fallow');
}
