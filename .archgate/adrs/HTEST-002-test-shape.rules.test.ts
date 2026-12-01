/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HTEST-002-test-shape.rules';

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

const blocks = ruleSet.rules['suite-three-blocks'];
const aaa = ruleSet.rules['test-body-aaa'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });
const BODY = "  it('x', () => {\n    // ARRANGE\n    // ACT\n    // ASSERT\n  });\n";
const SUITE = ['success cases', 'failure cases', 'edge cases']
  .map((name) => `describe('${name}', () => {\n${BODY}});\n`)
  .join('');

const ctxWith = (files: Record<string, string>) => makeCtx({ 'harness.config.json': CONFIG, ...files });

describe('success cases', () => {
  it('passes a suite with the three blocks and marked bodies', async () => {
    // ARRANGE
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': SUITE });
    // ACT
    await blocks.check(ctx);
    await aaa.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('lets a slow lane file and its fast sibling share the three blocks', async () => {
    // ARRANGE
    const fast = `describe('success cases', () => {\n${BODY}});\n`;
    const slow = `describe('failure cases', () => {\n${BODY}});\ndescribe('edge cases', () => {\n${BODY}});\n`;
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': fast, 'src/a.slow.test.ts': slow });
    // ACT
    await blocks.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a missing block and a fourth name', async () => {
    // ARRANGE
    const source = `describe('success cases', () => {\n${BODY}});\ndescribe('other', () => {\n${BODY}});\n`;
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': source });
    // ACT
    await blocks.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toMatch(/'other' is not one of/);
    expect(messagesOf(violations)).toMatch(/no top-level describe 'failure cases', 'edge cases'/);
  });

  it('fails a body with missing or out-of-order markers', async () => {
    // ARRANGE
    const source = "describe('success cases', () => {\n  it('x', () => {\n    // ACT\n    // ARRANGE\n  });\n});\n";
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': source });
    // ACT
    await aaa.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HTEST-002 [test-body-aaa])');
  });
});

describe('edge cases', () => {
  it('fails a combined or lower-case marker', async () => {
    // ARRANGE
    const source =
      "describe('success cases', () => {\n  it('x', () => {\n    // ARRANGE / ACT\n    // assert\n  });\n});\n";
    const { ctx, violations } = ctxWith({ 'src/a.test.ts': source });
    // ACT
    await aaa.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(2);
  });
});
