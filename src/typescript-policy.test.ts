import { describe, expect, it } from 'vitest';

import { decideTypescript } from './typescript-policy';

describe('success cases', () => {
  describe('decideTypescript', () => {
    it('installs TypeScript 7 when nothing needs the compiler API', () => {
      // ARRANGE
      // ACT
      const actual = decideTypescript({ apiDependentTools: [] });
      // ASSERT
      expect(actual).toEqual({ install: 'typescript@7', notice: undefined });
    });

    it('installs TypeScript 6 with a notice naming the tool when one needs the compiler API', () => {
      // ARRANGE
      // ACT
      const decision = decideTypescript({ apiDependentTools: ['ts-jest'] });
      // ASSERT
      expect(decision.install).toBe('typescript@6');
      expect(decision.notice).toMatch(/ts-jest/);
    });
  });
});

describe('failure cases', () => {
  describe('decideTypescript', () => {
    it('never downgrades an installed TypeScript 7 for an API-dependent tool', () => {
      // ARRANGE
      // ACT
      const actual = decideTypescript({ apiDependentTools: ['next'], typescriptMajor: 7 });
      // ASSERT
      expect(actual).toEqual({
        install: undefined,
        notice: undefined,
      });
    });
  });
});

describe('edge cases', () => {
  describe('decideTypescript', () => {
    it('keeps an installed TypeScript 6 and still tells the user why', () => {
      // ARRANGE
      // ACT
      const decision = decideTypescript({ apiDependentTools: ['typedoc'], typescriptMajor: 6 });
      // ASSERT
      expect(decision.install).toBeUndefined();
      expect(decision.notice).toMatch(/typedoc/);
    });

    it('moves an installed TypeScript 6 up to 7 when nothing needs the compiler API', () => {
      // ARRANGE
      // ACT
      const actual = decideTypescript({ apiDependentTools: [], typescriptMajor: 6 }).install;
      // ASSERT
      expect(actual).toBe('typescript@7');
    });

    it('keeps an installed TypeScript 7 when nothing needs the compiler API', () => {
      // ARRANGE
      // ACT
      const actual = decideTypescript({ apiDependentTools: [], typescriptMajor: 7 }).install;
      // ASSERT
      expect(actual).toBeUndefined();
    });

    it('moves an older TypeScript up to 6 for an API-dependent tool', () => {
      // ARRANGE
      // ACT
      const actual = decideTypescript({ apiDependentTools: ['vue-tsc'], typescriptMajor: 5 }).install;
      // ASSERT
      expect(actual).toBe('typescript@6');
    });
  });
});
