/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HMOD-002-file-classifiers-and-names.rules';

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

const rule = ruleSet.rules['hmod-file-names'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });

const run = async (path: string) => {
  const { ctx, violations } = makeCtx({ 'harness.config.json': CONFIG, [path]: 'export {};\n' });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it.each([
    'src/packages/billing/index.ts',
    'src/packages/billing/invoice-total.ts',
    'src/packages/billing/lib/round.pure.ts',
    'src/packages/billing/lib/store.impure.ts',
    'src/packages/billing/lib/invoice.types.ts',
    'src/packages/billing/lib/round.test.ts',
    'src/packages/billing/lib/round.slow.test.ts',
    'src/packages/billing/tests/checkout.build.test.ts',
  ])('passes %s', async (path) => {
    // ARRANGE
    const expected: unknown[] = [];
    // ACT
    const violations = await run(path);
    // ASSERT
    expect(violations).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([
    'src/packages/billing/index.pure.ts',
    'src/packages/billing/lib/round.ts',
    'src/packages/billing/lib/round.pure.types.ts',
    'src/packages/billing/lib/store.adapter.ts',
    'src/packages/billing/lib/utils.pure.ts',
    'src/packages/billing/helpers/round.pure.ts',
    'src/packages/billing/lib/roundTotal.pure.ts',
  ])('fails %s', async (path) => {
    // ARRANGE
    const tag = '(HMOD-002 [hmod-file-names])';
    // ACT
    const violations = await run(path);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('leaves files outside src/packages/ to HMOD-001', async () => {
    // ARRANGE
    const path = 'src/loose.pure.types.ts';
    // ACT
    const violations = await run(path);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
