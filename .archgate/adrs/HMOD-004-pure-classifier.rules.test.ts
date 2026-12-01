/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HMOD-004-pure-classifier.rules';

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

const rule = ruleSet.rules['pure-no-ambient-reads'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });

const run = async (source: string, path = 'src/packages/billing/lib/total.pure.ts') => {
  const { ctx, violations } = makeCtx({ 'harness.config.json': CONFIG, [path]: source });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it('passes a function of its arguments that reads a supplied Date in UTC', async () => {
    // ARRANGE
    const source = 'export const year = (at: Date): number => at.getUTCFullYear() + Math.max(0, 1);\n';
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    'const r = Math.random();',
    'const t = Date.now();',
    'const t = new Date();',
    'const t = new Date(...parts);',
    'const h = at.getHours();',
    'const s = n.toLocaleString();',
    'const e = process.env.X;',
    'const m = Math["random"];',
    'const M = Math;',
  ])('fails %s', async (source) => {
    // ARRANGE
    const tag = '(HMOD-004 [pure-no-ambient-reads])';
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('ignores files without the pure classifier', async () => {
    // ARRANGE
    const source = 'export const now = () => Date.now();\n';
    // ACT
    const violations = await run(source, 'src/packages/billing/lib/clock.impure.ts');
    // ASSERT
    expect(violations).toEqual([]);
  });
});
