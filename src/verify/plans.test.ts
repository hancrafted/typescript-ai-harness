import { describe, expect, it } from 'vitest';

import { planFor } from './plans';
import type { Plan, VerifyConfig } from './types';

const config: VerifyConfig = {
  baseBranch: 'main',
  buildScript: null,
  buildGlobs: [],
  extraSteps: [],
  testBudgetMilliseconds: 3_000,
  mutation: { minScore: 60, timeBudgetSeconds: 300 },
};

const names = (plan: Plan): string[][] => plan.phases.map((phase) => phase.map((step) => step.name));

describe('success cases', () => {
  describe('planFor', () => {
    it('quick is lint, format, typecheck and the changed tests in one phase, with no preflight', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('quick', config);
      // ASSERT
      expect(names(plan)).toEqual([['lint', 'format', 'typecheck', 'test']]);
      expect(plan.preflight).toBe(false);
      expect(plan.phases[0]?.at(-1)?.args).toEqual(['run', '--changed']);
    });

    it('commit stages the autofix first, then checks, with the changed tests', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('commit', config);
      // ASSERT
      expect(names(plan)).toEqual([['lint-staged'], ['archgate', 'docs', 'typecheck', 'test']]);
      expect(plan.preflight).toBe(true);
    });

    it('verify runs the cheap governance checks first, then lint, types, the whole suite, knip and boundaries', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('verify', config);
      // ASSERT
      expect(names(plan)).toEqual([
        ['archgate', 'docs', 'format'],
        ['lint', 'typecheck', 'test', 'knip', 'boundaries'],
      ]);
      expect(plan.phases[1]?.find((step) => step.name === 'test')?.args).toEqual(['run']);
    });

    it('holds the test lock for every test Step and no other', () => {
      // ARRANGE
      // ACT
      const locked = planFor('push', config, { paths: ['src/a.ts'], mergeBase: 'abc' })
        .plan.phases.flat()
        .filter((step) => step.testLock)
        .map((step) => step.name);
      // ASSERT
      expect(locked).toEqual(['test', 'slow']);
    });
  });

  describe('CI plans', () => {
    it('unit is the whole fast suite alone', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('unit', config);
      // ASSERT
      expect(names(plan)).toEqual([['test']]);
      expect(plan.phases[0]?.[0]?.args).toEqual(['run']);
    });
  });

  describe('CI plans', () => {
    it('build runs the build script, then the build-lane tests', () => {
      // ARRANGE
      const withBuild = { ...config, buildScript: 'build' };
      // ACT
      const { plan } = planFor('build', withBuild);
      // ASSERT
      expect(names(plan)).toEqual([['build'], ['build-tests']]);
      expect(plan.phases[0]?.[0]?.args).toEqual(['run', '-s', 'build']);
    });
  });

  describe('docs-only lanes', () => {
    it('commit runs the docs lane and the staged autofix only', () => {
      // ARRANGE
      // ACT
      const { plan, notes } = planFor('commit', config, { paths: ['README.md', 'docs/a.md'] });
      // ASSERT
      expect(names(plan)).toEqual([['lint-staged'], ['archgate', 'docs']]);
      expect(notes).toContain('docs-only change: running the docs lane only');
    });

    it('push runs the docs lane only and skips slow, mutation and build', () => {
      // ARRANGE
      const withBuild = { ...config, buildScript: 'build' };
      // ACT
      const { plan } = planFor('push', withBuild, {
        paths: ['README.md'],
        mergeBase: 'abc',
        pushedRefs: ['refs/heads/main'],
      });
      // ASSERT
      expect(names(plan)).toEqual([['archgate', 'docs', 'format']]);
    });

    it('a mixed change set runs every lane', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('commit', config, { paths: ['README.md', 'src/a.ts'] });
      // ASSERT
      expect(names(plan)).toEqual([['lint-staged'], ['archgate', 'docs', 'typecheck', 'test']]);
    });

    it('static runs the docs lane only, unit and build run nothing', () => {
      // ARRANGE
      const withBuild = { ...config, buildScript: 'build' };
      const changes = { paths: ['README.md', 'docs/a.md'], mergeBase: 'abc' };
      // ACT
      const actual = (['static', 'unit', 'build'] as const).map((name) => planFor(name, withBuild, changes));
      // ASSERT
      expect(actual.map(({ plan }) => names(plan))).toEqual([[['archgate', 'docs', 'format']], [], []]);
      for (const { notes } of actual) expect(notes).toContain('docs-only change: running the docs lane only');
    });

    it('does not classify the verify and quick plans', () => {
      // ARRANGE
      // ACT
      const actual = names(planFor('verify', config, { paths: ['README.md'] }).plan);
      // ASSERT
      expect(actual).toHaveLength(2);
    });
  });

  describe('push plan slow lane', () => {
    it('limits the slow lane to the changes since the merge-base', () => {
      // ARRANGE
      const changes = { paths: ['src/a.ts'], mergeBase: 'abc123' };
      // ACT
      const { plan } = planFor('push', config, changes);
      // ASSERT
      const slow = plan.phases.flat().find((step) => step.name === 'slow');
      expect(slow?.args).toEqual([
        'run',
        '--config',
        'vitest.slow.config.ts',
        '--changed',
        'abc123',
        '--passWithNoTests',
      ]);
      expect(slow?.requires).toEqual({ file: 'vitest.slow.config.ts' });
    });

    it('runs the whole slow lane and says so when there is no merge-base', () => {
      // ARRANGE
      // ACT
      const { plan, notes } = planFor('push', config, { paths: [], mergeBase: null });
      // ASSERT
      expect(plan.phases.flat().find((step) => step.name === 'slow')?.args).toEqual([
        'run',
        '--config',
        'vitest.slow.config.ts',
      ]);
      expect(notes).toContain('no merge-base with the default branch: running the whole slow lane');
    });
  });

  describe('push plan build', () => {
    const withBuild = { ...config, buildScript: 'build', buildGlobs: ['src/**'] };

    const buildOf = (plan: Plan): boolean => plan.phases.flat().some((step) => step.name === 'build');

    it('builds when there is no merge-base', () => {
      // ARRANGE
      // ACT
      const actual = buildOf(planFor('push', withBuild, { paths: [], mergeBase: null }).plan);
      // ASSERT
      expect(actual).toBe(true);
    });
  });

  describe('extra steps', () => {
    const extra = {
      ...config,
      extraSteps: [
        { name: 'spell', command: 'cspell', args: ['.'], plans: ['verify' as const], lane: 'code' as const },
      ],
    };

    it('joins the last phase of the plans it names', () => {
      // ARRANGE
      // ACT
      const actual = names(planFor('verify', extra).plan)[1];
      // ASSERT
      expect(actual).toContain('spell');
      expect(names(planFor('quick', extra).plan).flat()).not.toContain('spell');
    });

    it('is dropped with its lane on a docs-only change', () => {
      // ARRANGE
      // ACT
      const docsExtra = { ...extra, extraSteps: [{ ...extra.extraSteps[0], plans: ['commit' as const] }] };
      // ASSERT
      expect(names(planFor('commit', docsExtra, { paths: ['a.md'] }).plan).flat()).not.toContain('spell');
    });
  });
});

describe('edge cases', () => {
  describe('CI plans', () => {
    it('static is the verify checks without any test, and runs no preflight', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('static', config);
      // ASSERT
      expect(names(plan)).toEqual([
        ['archgate', 'docs', 'format'],
        ['lint', 'typecheck', 'knip', 'boundaries'],
      ]);
      expect(plan.preflight).toBe(false);
    });

    it('nightly runs the whole slow lane, which may be empty, beside the fast suite for the budget', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('nightly', config);
      // ASSERT
      expect(names(plan)).toEqual([['slow', 'test']]);
      expect(plan.phases[0]?.[0]?.args).toEqual(['run', '--config', 'vitest.slow.config.ts', '--passWithNoTests']);
    });
  });

  describe('push plan slow lane', () => {
    it('keeps the mutation lane as an advisory Step that needs a test:mutation script and its own lock', () => {
      // ARRANGE
      const changes = { paths: ['src/a.ts'], mergeBase: 'abc' };
      // ACT
      const { plan } = planFor('push', config, changes);
      // ASSERT
      const mutation = plan.phases.flat().find((step) => step.lane === 'mutation');
      expect(mutation?.requires).toEqual({ script: 'test:mutation' });
      expect(mutation?.testLock).toBeUndefined();
      expect(mutation?.showOutput).toBe(true);
    });
  });

  describe('push plan build', () => {
    const withBuild = { ...config, buildScript: 'build', buildGlobs: ['src/**'] };

    const buildOf = (plan: Plan): boolean => plan.phases.flat().some((step) => step.name === 'build');

    it('builds on a push to the default branch', () => {
      // ARRANGE
      // ACT
      const { plan, notes } = planFor('push', withBuild, {
        paths: ['x.ts'],
        mergeBase: 'abc',
        pushedRefs: ['refs/heads/main'],
      });
      // ASSERT
      expect(buildOf(plan)).toBe(true);
      expect(notes).toContain('push to main: building');
    });

    it('runs the build tests in a phase after the build', () => {
      // ARRANGE
      const inputs = { paths: ['src/a.ts'], mergeBase: 'abc', pushedRefs: [] };
      // ACT
      const { plan } = planFor('push', withBuild, inputs);
      // ASSERT
      const order = plan.phases.flat().map((step) => step.name);
      expect(order.indexOf('build-tests')).toBe(order.indexOf('build') + 1);
      expect(plan.phases.at(-1)?.[0]?.args).toEqual(['run', '--config', 'vitest.build.config.ts', '--passWithNoTests']);
    });

    it('builds when a build input changed, skips when none did', () => {
      // ARRANGE
      // ACT
      const actual = buildOf(
        planFor('push', withBuild, { paths: ['src/a.ts'], mergeBase: 'abc', pushedRefs: [] }).plan,
      );
      // ASSERT
      expect(actual).toBe(true);
      const skipped = planFor('push', withBuild, { paths: ['scripts/a.ts'], mergeBase: 'abc', pushedRefs: [] });
      expect(buildOf(skipped.plan)).toBe(false);
      expect(skipped.notes).toContain('no build input changed since abc: skipping the build');
    });
  });
});

describe('failure cases', () => {
  describe('push plan build', () => {
    const buildOf = (plan: Plan): boolean => plan.phases.flat().some((step) => step.name === 'build');

    it('never runs build tests without a build', () => {
      // ARRANGE
      const inputs = { paths: ['src/a.ts'], mergeBase: null };
      // ACT
      const { plan } = planFor('push', config, inputs);
      // ASSERT
      expect(plan.phases.flat().map((step) => step.name)).not.toContain('build-tests');
    });

    it('the CI build plan runs no build tests without a build script', () => {
      // ARRANGE
      // ACT
      const { plan } = planFor('build', config);
      // ASSERT
      expect(names(plan)).toEqual([]);
    });

    it('never builds without a build script', () => {
      // ARRANGE
      // ACT
      const actual = buildOf(planFor('push', config, { paths: ['src/a.ts'], mergeBase: null }).plan);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});
