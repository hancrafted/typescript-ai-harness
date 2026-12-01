/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HMOD-001-source-layout.rules';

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

const rule = ruleSet.rules['hmod-source-layout'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts', 'scripts/**/*.ts'] });

const run = async (paths: string[]) => {
  const files = Object.fromEntries(paths.map((path) => [path, 'export {};\n']));
  const { ctx, violations } = makeCtx({ 'harness.config.json': CONFIG, ...files });
  await rule.check(ctx);
  return violations;
};

describe('success cases', () => {
  it('passes files inside kebab-case Packages', async () => {
    // ARRANGE
    const paths = ['src/packages/price-engine/index.ts', 'src/packages/price-engine/lib/round.pure.ts'];
    // ACT
    const violations = await run(paths);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each(['src/index.ts', 'src/packages/index.ts', 'src/lib/thing.ts', 'src/packages/PriceEngine/index.ts'])(
    'fails %s',
    async (path) => {
      // ARRANGE
      const tag = '(HMOD-001 [hmod-source-layout])';
      // ACT
      const violations = await run([path]);
      // ASSERT
      expect(messagesOf(violations)).toContain(tag);
    },
  );
});

describe('edge cases', () => {
  it('leaves governed files outside src/ alone', async () => {
    // ARRANGE
    const paths = ['scripts/release.ts'];
    // ACT
    const violations = await run(paths);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
