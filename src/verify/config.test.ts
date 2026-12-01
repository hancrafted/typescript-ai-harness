import { describe, expect, it } from 'vitest';

import { parseVerifyConfig } from './config';

describe('parseVerifyConfig', () => {
  it('uses the detected base branch and the defaults for an empty config', () => {
    expect(parseVerifyConfig({}, 'trunk')).toEqual({
      baseBranch: 'trunk',
      buildScript: null,
      buildGlobs: [],
      extraSteps: [],
      testBudgetMilliseconds: 3_000,
      mutation: { minScore: 60, timeBudgetSeconds: 300 },
    });
  });

  it('reads the mutation score threshold and the pre-push time cap', () => {
    const { mutation } = parseVerifyConfig({ mutationMinScore: 80, mutationTimeBudgetSeconds: 120 }, 'main');
    expect(mutation).toEqual({ minScore: 80, timeBudgetSeconds: 120 });
  });

  it('rejects a mutation score above 100 percent', () => {
    expect(() => parseVerifyConfig({ mutationMinScore: 150 }, 'main')).toThrow(/mutationMinScore/);
  });

  it('reads the project values', () => {
    const config = parseVerifyConfig(
      { baseBranch: 'develop', buildScript: 'build', buildGlobs: ['src/**'], testBudgetMilliseconds: 1_000 },
      'main',
    );
    expect(config).toMatchObject({
      baseBranch: 'develop',
      buildScript: 'build',
      buildGlobs: ['src/**'],
      testBudgetMilliseconds: 1_000,
    });
  });

  it('gives an extra step the verify and push plans and the code lane by default', () => {
    const { extraSteps } = parseVerifyConfig({ extraVerifySteps: [{ name: 'spell', command: 'cspell' }] }, 'main');
    expect(extraSteps).toEqual([
      { name: 'spell', command: 'cspell', args: [], plans: ['verify', 'push'], lane: 'code' },
    ]);
  });

  it('rejects a malformed extra step instead of dropping it', () => {
    expect(() => parseVerifyConfig({ extraVerifySteps: [{ name: 'x' }] }, 'main')).toThrow(/extraVerifySteps\[0\]/);
    expect(() =>
      parseVerifyConfig({ extraVerifySteps: [{ name: 'x', command: 'y', plans: ['nope'] }] }, 'main'),
    ).toThrow(/plans/);
    expect(() => parseVerifyConfig({ extraVerifySteps: [{ name: 'x', command: 'y', lane: 'slow' }] }, 'main')).toThrow(
      /lane/,
    );
    expect(() => parseVerifyConfig({ extraVerifySteps: 'x' }, 'main')).toThrow(/list/);
  });
});
