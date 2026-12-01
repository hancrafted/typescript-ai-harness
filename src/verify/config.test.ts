import { describe, expect, it } from 'vitest';

import { parseVerifyConfig } from './config';

describe('success cases', () => {
  describe('parseVerifyConfig', () => {
    it('reads the mutation score threshold and the pre-push time cap', () => {
      // ARRANGE
      // ACT
      const { mutation } = parseVerifyConfig({ mutationMinScore: 80, mutationTimeBudgetSeconds: 120 }, 'main');
      // ASSERT
      expect(mutation).toEqual({ minScore: 80, timeBudgetSeconds: 120 });
    });

    it('reads the project values', () => {
      // ARRANGE
      // ACT
      const config = parseVerifyConfig(
        { baseBranch: 'develop', buildScript: 'build', buildGlobs: ['src/**'], testBudgetMilliseconds: 1_000 },
        'main',
      );
      // ASSERT
      expect(config).toMatchObject({
        baseBranch: 'develop',
        buildScript: 'build',
        buildGlobs: ['src/**'],
        testBudgetMilliseconds: 1_000,
      });
    });
  });
});

describe('failure cases', () => {
  describe('parseVerifyConfig', () => {
    it('rejects a mutation score above 100 percent', () => {
      // ARRANGE
      // ACT
      const actual = () => parseVerifyConfig({ mutationMinScore: 150 }, 'main');
      // ASSERT
      expect(actual).toThrow(/mutationMinScore/);
    });

    it('rejects a malformed extra step instead of dropping it', () => {
      // ARRANGE
      // ACT
      const actual = () => parseVerifyConfig({ extraVerifySteps: [{ name: 'x' }] }, 'main');
      // ASSERT
      expect(actual).toThrow(/extraVerifySteps\[0\]/);
      expect(() =>
        parseVerifyConfig({ extraVerifySteps: [{ name: 'x', command: 'y', plans: ['nope'] }] }, 'main'),
      ).toThrow(/plans/);
      expect(() =>
        parseVerifyConfig({ extraVerifySteps: [{ name: 'x', command: 'y', lane: 'slow' }] }, 'main'),
      ).toThrow(/lane/);
      expect(() => parseVerifyConfig({ extraVerifySteps: 'x' }, 'main')).toThrow(/list/);
    });
  });
});

describe('edge cases', () => {
  describe('parseVerifyConfig', () => {
    it('uses the detected base branch and the defaults for an empty config', () => {
      // ARRANGE
      // ACT
      const actual = parseVerifyConfig({}, 'trunk');
      // ASSERT
      expect(actual).toEqual({
        baseBranch: 'trunk',
        buildScript: null,
        buildGlobs: [],
        extraSteps: [],
        testBudgetMilliseconds: 3_000,
        mutation: { minScore: 60, timeBudgetSeconds: 300 },
      });
    });

    it('gives an extra step the verify and push plans and the code lane by default', () => {
      // ARRANGE
      // ACT
      const { extraSteps } = parseVerifyConfig({ extraVerifySteps: [{ name: 'spell', command: 'cspell' }] }, 'main');
      // ASSERT
      expect(extraSteps).toEqual([
        { name: 'spell', command: 'cspell', args: [], plans: ['verify', 'push'], lane: 'code' },
      ]);
    });
  });
});
