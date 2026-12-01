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

describe('planFor', () => {
  it('quick is lint, format, typecheck and the changed tests in one phase, with no preflight', () => {
    const { plan } = planFor('quick', config);
    expect(names(plan)).toEqual([['lint', 'format', 'typecheck', 'test']]);
    expect(plan.preflight).toBe(false);
    expect(plan.phases[0]?.at(-1)?.args).toEqual(['run', '--changed']);
  });

  it('commit stages the autofix first, then checks, with the changed tests', () => {
    const { plan } = planFor('commit', config);
    expect(names(plan)).toEqual([['lint-staged'], ['archgate', 'docs', 'typecheck', 'test']]);
    expect(plan.preflight).toBe(true);
  });

  it('verify runs the cheap governance checks first, then lint, types, the whole suite, knip and boundaries', () => {
    const { plan } = planFor('verify', config);
    expect(names(plan)).toEqual([
      ['archgate', 'docs', 'format'],
      ['lint', 'typecheck', 'test', 'knip', 'boundaries'],
    ]);
    expect(plan.phases[1]?.find((step) => step.name === 'test')?.args).toEqual(['run']);
  });

  it('holds the test lock for every test Step and no other', () => {
    const locked = planFor('push', config, { paths: ['src/a.ts'], mergeBase: 'abc' })
      .plan.phases.flat()
      .filter((step) => step.testLock)
      .map((step) => step.name);
    expect(locked).toEqual(['test', 'slow']);
  });
});

describe('CI plans', () => {
  it('static is the verify checks without any test, and runs no preflight', () => {
    const { plan } = planFor('static', config);
    expect(names(plan)).toEqual([
      ['archgate', 'docs', 'format'],
      ['lint', 'typecheck', 'knip', 'boundaries'],
    ]);
    expect(plan.preflight).toBe(false);
  });

  it('unit is the whole fast suite alone', () => {
    const { plan } = planFor('unit', config);
    expect(names(plan)).toEqual([['test']]);
    expect(plan.phases[0]?.[0]?.args).toEqual(['run']);
  });

  it('nightly runs the whole slow lane, which may be empty, beside the fast suite for the budget', () => {
    const { plan } = planFor('nightly', config);
    expect(names(plan)).toEqual([['slow', 'test']]);
    expect(plan.phases[0]?.[0]?.args).toEqual(['run', '--config', 'vitest.slow.config.ts', '--passWithNoTests']);
  });
});

describe('docs-only lanes', () => {
  it('commit runs the docs lane and the staged autofix only', () => {
    const { plan, notes } = planFor('commit', config, { paths: ['README.md', 'docs/a.md'] });
    expect(names(plan)).toEqual([['lint-staged'], ['archgate', 'docs']]);
    expect(notes).toContain('docs-only change: running the docs lane only');
  });

  it('push runs the docs lane only and skips slow, mutation and build', () => {
    const withBuild = { ...config, buildScript: 'build' };
    const { plan } = planFor('push', withBuild, {
      paths: ['README.md'],
      mergeBase: 'abc',
      pushedRefs: ['refs/heads/main'],
    });
    expect(names(plan)).toEqual([['archgate', 'docs', 'format']]);
  });

  it('a mixed change set runs every lane', () => {
    const { plan } = planFor('commit', config, { paths: ['README.md', 'src/a.ts'] });
    expect(names(plan)).toEqual([['lint-staged'], ['archgate', 'docs', 'typecheck', 'test']]);
  });

  it('does not classify the verify and quick plans', () => {
    expect(names(planFor('verify', config, { paths: ['README.md'] }).plan)).toHaveLength(2);
  });
});

describe('push plan slow lane', () => {
  it('limits the slow lane to the changes since the merge-base', () => {
    const { plan } = planFor('push', config, { paths: ['src/a.ts'], mergeBase: 'abc123' });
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
    const { plan, notes } = planFor('push', config, { paths: [], mergeBase: null });
    expect(plan.phases.flat().find((step) => step.name === 'slow')?.args).toEqual([
      'run',
      '--config',
      'vitest.slow.config.ts',
    ]);
    expect(notes).toContain('no merge-base with the default branch: running the whole slow lane');
  });

  it('keeps the mutation lane as an advisory Step that needs a test:mutation script and its own lock', () => {
    const { plan } = planFor('push', config, { paths: ['src/a.ts'], mergeBase: 'abc' });
    const mutation = plan.phases.flat().find((step) => step.lane === 'mutation');
    expect(mutation?.requires).toEqual({ script: 'test:mutation' });
    expect(mutation?.testLock).toBeUndefined();
    expect(mutation?.showOutput).toBe(true);
  });
});

describe('push plan build', () => {
  const withBuild = { ...config, buildScript: 'build', buildGlobs: ['src/**'] };
  const buildOf = (plan: Plan): boolean => plan.phases.flat().some((step) => step.name === 'build');

  it('never builds without a build script', () => {
    expect(buildOf(planFor('push', config, { paths: ['src/a.ts'], mergeBase: null }).plan)).toBe(false);
  });

  it('builds on a push to the default branch', () => {
    const { plan, notes } = planFor('push', withBuild, {
      paths: ['x.ts'],
      mergeBase: 'abc',
      pushedRefs: ['refs/heads/main'],
    });
    expect(buildOf(plan)).toBe(true);
    expect(notes).toContain('push to main: building');
  });

  it('builds when a build input changed, skips when none did', () => {
    expect(buildOf(planFor('push', withBuild, { paths: ['src/a.ts'], mergeBase: 'abc', pushedRefs: [] }).plan)).toBe(
      true,
    );
    const skipped = planFor('push', withBuild, { paths: ['scripts/a.ts'], mergeBase: 'abc', pushedRefs: [] });
    expect(buildOf(skipped.plan)).toBe(false);
    expect(skipped.notes).toContain('no build input changed since abc: skipping the build');
  });

  it('builds when there is no merge-base', () => {
    expect(buildOf(planFor('push', withBuild, { paths: [], mergeBase: null }).plan)).toBe(true);
  });
});

describe('extra steps', () => {
  const extra = {
    ...config,
    extraSteps: [{ name: 'spell', command: 'cspell', args: ['.'], plans: ['verify' as const], lane: 'code' as const }],
  };

  it('joins the last phase of the plans it names', () => {
    expect(names(planFor('verify', extra).plan)[1]).toContain('spell');
    expect(names(planFor('quick', extra).plan).flat()).not.toContain('spell');
  });

  it('is dropped with its lane on a docs-only change', () => {
    const docsExtra = { ...extra, extraSteps: [{ ...extra.extraSteps[0], plans: ['commit' as const] }] };
    expect(names(planFor('commit', docsExtra, { paths: ['a.md'] }).plan).flat()).not.toContain('spell');
  });
});
