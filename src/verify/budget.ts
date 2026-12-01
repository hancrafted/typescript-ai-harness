import path from 'node:path';

import type { VitestJsonReport } from './types';

export interface OverBudget {
  file: string;
  test: string;
  milliseconds: number;
}

/** The tests of a vitest JSON report that ran longer than the budget, slowest first. */
export function overBudget(report: VitestJsonReport, budgetMilliseconds: number, root: string): OverBudget[] {
  return report.testResults
    .flatMap((result) =>
      result.assertionResults.map((test) => ({
        file: path.relative(root, result.name).split(path.sep).join('/'),
        test: test.fullName,
        milliseconds: test.duration ?? 0,
      })),
    )
    .filter((test) => test.milliseconds > budgetMilliseconds)
    .sort((a, b) => b.milliseconds - a.milliseconds);
}

export function budgetReport(over: readonly OverBudget[], budgetMilliseconds: number): string[] {
  if (over.length === 0) return [];
  const count = over.length === 1 ? '1 fast test' : `${over.length} fast tests`;
  const lines = over.map((test) => `  ${(test.milliseconds / 1000).toFixed(1)} s  ${test.file} > ${test.test}`);
  return [
    `! ${count} ran past the ${budgetMilliseconds / 1000} s budget (move it to a *.slow.test.ts or speed it up):`,
    ...lines,
  ];
}
