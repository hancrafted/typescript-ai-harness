/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HTEST-001-test-determinism.rules';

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

const rule = ruleSet.rules['test-determinism'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });

const run = async (source: string, path = 'src/a.test.ts') => {
  const { ctx, violations } = makeCtx({ 'harness.config.json': CONFIG, [path]: source });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it('passes a test with explicit inputs and a hand-written stand-in', async () => {
    // ARRANGE
    const source = "const clock = () => new Date('2026-01-01');\nit('x', () => {\n  expect(f(clock)).toBe(1);\n});\n";
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    "vi.mock('./x');",
    'vi.spyOn(console, "log");',
    'expect(x).toMatchSnapshot();',
    "it.skip('x', () => {});",
    "describe.only('x', () => {});",
    'const now = Date.now();',
    'const now = new Date();',
    'const seed = Math.random();',
    'jest.fn();',
  ])('fails %s', async (source) => {
    // ARRANGE
    const tag = '(HTEST-001 [test-determinism])';
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('ignores non-test files and comment lines', async () => {
    // ARRANGE
    const source = '// Date.now()\nexport const now = () => Date.now();\n';
    // ACT
    const violations = await run(source, 'src/clock.ts');
    // ASSERT
    expect(violations).toEqual([]);
  });
});
