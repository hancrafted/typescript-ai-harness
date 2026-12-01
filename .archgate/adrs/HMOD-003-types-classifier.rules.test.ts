/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HMOD-003-types-classifier.rules';

interface Reported {
  message: string;
  file?: string;
  line?: number;
}

function globToRegExp(pattern: string): RegExp {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (pattern.startsWith('**/', i)) {
      source += '(?:.*/)?';
      i += 2;
    } else if (pattern.startsWith('**', i)) {
      source += '.*';
      i += 1;
    } else if (ch === '*') source += '[^/]*';
    else if (ch === '{') source += '(?:';
    else if (ch === '}') source += ')';
    else if (ch === ',') source += '|';
    else source += ch.replace(/[.+?^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}$`);
}

function makeCtx(files: Record<string, string>) {
  const violations: Reported[] = [];
  const paths = Object.keys(files);
  const ctx = {
    projectRoot: '/repo',
    scopedFiles: paths,
    changedFiles: [],
    async glob(pattern: string) {
      const re = globToRegExp(pattern);
      return paths.filter((path) => re.test(path));
    },
    async readFile(path: string) {
      if (path in files) return files[path];
      throw new Error(`ENOENT: ${path}`);
    },
    async readJSON(path: string) {
      if (path in files) return JSON.parse(files[path]);
      throw new Error(`ENOENT: ${path}`);
    },
    async grep(path: string, pattern: RegExp) {
      const lines = (files[path] ?? '').split('\n');
      return lines.flatMap((content, index) =>
        pattern.test(content) ? [{ file: path, line: index + 1, column: 1, content }] : [],
      );
    },
    report: {
      violation: (reported: Reported) => violations.push(reported),
      warning: () => undefined,
      info: () => undefined,
    },
  } as unknown as RuleContext;
  return { ctx, violations };
}

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const rule = ruleSet.rules['hmod-types-placement'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });

const run = async (path: string, source: string) => {
  const { ctx, violations } = makeCtx({ 'harness.config.json': CONFIG, [path]: source });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it('passes declarations in a types file and a re-export from an entry point', async () => {
    // ARRANGE
    const types =
      "import type { Money } from './money.types';\nexport interface Invoice { total: Money }\nexport type Id = string;\n";
    const entry = "export type { Invoice } from './lib/invoice.types';\ninterface Local { a: 1 }\n";
    // ACT
    const fromTypes = await run('src/packages/billing/lib/invoice.types.ts', types);
    const fromEntry = await run('src/packages/billing/index.ts', entry);
    // ASSERT
    expect([...fromTypes, ...fromEntry]).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    ['src/packages/billing/lib/total.pure.ts', 'export interface Total { a: 1 }'],
    ['src/packages/billing/lib/total.pure.ts', 'export type Total = number;'],
    ['src/packages/billing/lib/total.pure.ts', 'export enum Kind { A }'],
    ['src/packages/billing/lib/invoice.types.ts', 'export const zero = 0;'],
    ['src/packages/billing/lib/invoice.types.ts', "import { money } from './money.pure';"],
  ])('fails %s: %s', async (path, source) => {
    // ARRANGE
    const tag = '(HMOD-003 [hmod-types-placement])';
    // ACT
    const violations = await run(path, source);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('ignores test files and files outside src/packages/', async () => {
    // ARRANGE
    const source = 'export interface Fixture { a: 1 }';
    // ACT
    const inTest = await run('src/packages/billing/lib/total.test.ts', source);
    const outside = await run('src/other.ts', source);
    // ASSERT
    expect([...inTest, ...outside]).toEqual([]);
  });
});
