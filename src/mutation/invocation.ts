import path from 'node:path';

import type { MutationSettings } from '../verify/types';

export type MutationMode = 'advisory' | 'gate';

export const RUNNER_CONFIG = 'vitest.mutation.config.ts';

export interface MutationFacts {
  mergeBase: string | null;
  hasRunnerConfig: boolean;
}

export interface Invocation {
  args: string[];
  notes: string[];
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

export function cacheDirectory(gitCommonDir: string | null, ci: boolean): string | null {
  if (ci || gitCommonDir === null) return null;
  return path.join(gitCommonDir, 'harness-cache', 'fallow');
}
