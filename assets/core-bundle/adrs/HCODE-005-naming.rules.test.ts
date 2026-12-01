/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-005-naming.rules';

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

const rule = ruleSet.rules['unit-suffix-in-full'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'] });

const run = async (source: string) => {
  const { ctx, violations } = makeCtx({ 'harness.config.json': CONFIG, 'src/a.ts': source });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it.each([
    'const retryDelayMilliseconds = 5;',
    'const TIMEOUT_MILLISECONDS = 5;',
    'function isAdmin(): boolean { return true; }',
    'const items = [];',
    'interface Box { widthPixels: number }',
  ])('passes %s', async (source) => {
    // ARRANGE
    const expected: unknown[] = [];
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(violations).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['const fadeMs = 5;', 'Milliseconds'],
    ['const FADE_MS = 5;', 'Milliseconds'],
    ['let fade_ms = 5;', 'Milliseconds'],
    ['const gapPx = 5;', 'Pixels'],
    ['function roomMin() {}', 'Minutes or Minimum'],
    ['type Opts = { delaySec: number };', 'Seconds'],
  ])('fails %s', async (source, fullWord) => {
    // ARRANGE
    const tag = '(HCODE-005 [unit-suffix-in-full])';
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(messagesOf(violations)).toContain(fullWord);
    expect(messagesOf(violations)).toContain(tag);
  });
});

describe('edge cases', () => {
  it('ignores comment lines and strings that are not declarations', async () => {
    // ARRANGE
    const source = "// const fadeMs = 5;\nconsole.log('delayMs');\n";
    // ACT
    const violations = await run(source);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
