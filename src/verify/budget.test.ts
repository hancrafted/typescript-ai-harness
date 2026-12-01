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

describe('overBudget', () => {
  it('returns the tests over the budget, slowest first, with root-relative slash paths', () => {
    expect(overBudget(report, 3_000, root)).toEqual([
      { file: 'src/b.test.ts', test: 'slowest', milliseconds: 9_000 },
      { file: 'src/a.test.ts', test: 'a slow one', milliseconds: 3_500 },
    ]);
  });

  it('does not report a test exactly at the budget', () => {
    expect(overBudget(report, 3_500, root).map((test) => test.test)).toEqual(['slowest']);
  });
});

describe('budgetReport', () => {
  it('is empty when nothing ran over', () => {
    expect(budgetReport([], 3_000)).toEqual([]);
  });

  it('names the budget, the count and every slow test', () => {
    const lines = budgetReport(overBudget(report, 3_000, root), 3_000);
    expect(lines[0]).toContain('2 fast tests ran past the 3 s budget');
    expect(lines[1]).toContain('9.0 s  src/b.test.ts > slowest');
  });
});
