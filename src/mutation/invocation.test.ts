import path from 'node:path';

import { describe, expect, it } from 'vitest';

import type { MutationSettings } from '../verify/types';
import { cacheDirectory, invocation, outcome, RUNNER_CONFIG } from './invocation';

const settings: MutationSettings = { minScore: 70, timeBudgetSeconds: 300 };
const facts = { mergeBase: 'abc123', hasRunnerConfig: true };

describe('invocation', () => {
  describe('success cases', () => {
    it('limits the advisory run to the code changed since the merge-base, with the time cap', () => {
      // ARRANGE
      const mode = 'advisory';
      // ACT
      const { args } = invocation(mode, settings, facts);
      // ASSERT
      expect(args).toEqual([
        'mutation',
        '--base',
        'abc123',
        '--type-aware',
        '--typecheck',
        '--allow-dirty',
        '--runner-config',
        RUNNER_CONFIG,
        '--time-budget',
        '300s',
      ]);
    });

    it('runs the gate over the whole codebase with the score threshold and no time cap', () => {
      // ARRANGE
      const mode = 'gate';
      // ACT
      const { args } = invocation(mode, settings, facts);
      // ASSERT
      expect(args).toContain('--all');
      expect(args).toContain('--typecheck');
      expect(args.slice(args.indexOf('--min-score'))).toEqual(['--min-score', '70']);
      expect(args).not.toContain('--time-budget');
      expect(args).not.toContain('--base');
    });

    it('waits for the mutation lock no longer than the cap in the advisory run', () => {
      // ARRANGE
      const mode = 'advisory';
      // ACT
      const { lockWaitMilliseconds } = invocation(mode, settings, facts);
      // ASSERT
      expect(lockWaitMilliseconds).toBe(300_000);
    });
  });

  describe('failure cases', () => {
    it('never passes a score threshold to the advisory run', () => {
      // ARRANGE
      const mode = 'advisory';
      // ACT
      const { args } = invocation(mode, settings, facts);
      // ASSERT
      expect(args).not.toContain('--min-score');
    });
  });

  describe('edge cases', () => {
    it('mutates the whole codebase under the cap when there is no merge-base, and says so', () => {
      // ARRANGE
      const noBase = { ...facts, mergeBase: null };
      // ACT
      const { args, notes } = invocation('advisory', settings, noBase);
      // ASSERT
      expect(args).toContain('--all');
      expect(args).toContain('--time-budget');
      expect(notes.join(' ')).toContain('no merge-base');
    });

    it('leaves out the runner config when the Target has none', () => {
      // ARRANGE
      const without = { ...facts, hasRunnerConfig: false };
      // ACT
      const { args } = invocation('advisory', settings, without);
      // ASSERT
      expect(args).not.toContain('--runner-config');
    });
  });
});

describe('outcome', () => {
  describe('success cases', () => {
    it('passes the gate at or above the threshold', () => {
      // ARRANGE
      const fallowCode = 0;
      // ACT
      const result = outcome('gate', settings, fallowCode);
      // ASSERT
      expect(result.code).toBe(0);
      expect(result.line).toContain('70%');
    });

    it('lets the advisory run pass and names the cap', () => {
      // ARRANGE
      const fallowCode = 0;
      // ACT
      const result = outcome('advisory', settings, fallowCode);
      // ASSERT
      expect(result).toEqual({ code: 0, line: expect.stringContaining('300 s') });
    });
  });

  describe('failure cases', () => {
    it('fails the gate under the threshold', () => {
      // ARRANGE
      const fallowCode = 1;
      // ACT
      const result = outcome('gate', settings, fallowCode);
      // ASSERT
      expect(result.code).toBe(1);
      expect(result.line).toContain('below 70%');
    });

    it('fails the gate when fallow itself fails', () => {
      // ARRANGE
      const fallowCode = 2;
      // ACT
      const result = outcome('gate', settings, fallowCode);
      // ASSERT
      expect(result.code).toBe(1);
      expect(result.line).toContain('exit code 2');
    });

    it('does not block the push when fallow fails in the advisory run, and says it failed', () => {
      // ARRANGE
      const fallowCode = 2;
      // ACT
      const result = outcome('advisory', settings, fallowCode);
      // ASSERT
      expect(result.code).toBe(0);
      expect(result.line).toContain('fallow failed with exit code 2');
    });
  });

  describe('edge cases', () => {
    it('does not block the advisory run on a gate-style exit code 1', () => {
      // ARRANGE
      const fallowCode = 1;
      // ACT
      const result = outcome('advisory', settings, fallowCode);
      // ASSERT
      expect(result.code).toBe(0);
    });
  });
});

describe('cacheDirectory', () => {
  describe('success cases', () => {
    it('puts the cache in the git common directory that every worktree shares', () => {
      // ARRANGE
      const common = path.join('/repo', '.git');
      // ACT
      const dir = cacheDirectory(common, false);
      // ASSERT
      expect(dir).toBe(path.join(common, 'harness-cache', 'fallow'));
    });
  });

  describe('failure cases', () => {
    it('uses the default cache outside git, where nothing is shared', () => {
      // ARRANGE
      const common = null;
      // ACT
      const dir = cacheDirectory(common, false);
      // ASSERT
      expect(dir).toBeNull();
    });
  });

  describe('edge cases', () => {
    it('uses the default cache in CI, which the workflow restores', () => {
      // ARRANGE
      const common = path.join('/repo', '.git');
      // ACT
      const dir = cacheDirectory(common, true);
      // ASSERT
      expect(dir).toBeNull();
    });
  });
});
