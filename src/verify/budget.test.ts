import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { budgetReport, overBudget } from './budget';

const root = path.resolve('project');

const report = {
  testResults: [
    {
      name: path.join(root, 'src', 'a.test.ts'),
      assertionResults: [
        { fullName: 'a fast one', duration: 20 },
        { fullName: 'a slow one', duration: 3_500 },
        { fullName: 'no timing', duration: null },
      ],
    },
    { name: path.join(root, 'src', 'b.test.ts'), assertionResults: [{ fullName: 'slowest', duration: 9_000 }] },
  ],
};

describe('success cases', () => {
  describe('overBudget', () => {
    it('returns the tests over the budget, slowest first, with root-relative slash paths', () => {
      // ARRANGE
      // ACT
      const actual = overBudget(report, 3_000, root);
      // ASSERT
      expect(actual).toEqual([
        { file: 'src/b.test.ts', test: 'slowest', milliseconds: 9_000 },
        { file: 'src/a.test.ts', test: 'a slow one', milliseconds: 3_500 },
      ]);
    });
  });

  describe('budgetReport', () => {
    it('names the budget, the count and every slow test', () => {
      // ARRANGE
      // ACT
      const lines = budgetReport(overBudget(report, 3_000, root), 3_000);
      // ASSERT
      expect(lines[0]).toContain('2 fast tests ran past the 3 s budget');
      expect(lines[1]).toContain('9.0 s  src/b.test.ts > slowest');
    });
  });
});

describe('edge cases', () => {
  describe('budgetReport', () => {
    it('is empty when nothing ran over', () => {
      // ARRANGE
      // ACT
      const actual = budgetReport([], 3_000);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('overBudget', () => {
    it('does not report a test exactly at the budget', () => {
      // ARRANGE
      // ACT
      const actual = overBudget(report, 3_500, root).map((test) => test.test);
      // ASSERT
      expect(actual).toEqual(['slowest']);
    });
  });
});
