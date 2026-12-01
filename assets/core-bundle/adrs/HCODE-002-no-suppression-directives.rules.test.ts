/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-002-no-suppression-directives.rules';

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

const rule = ruleSet.rules['no-suppression-directives'];
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'], adrExemptions: { 'HCODE-002': ['src/legacy/**'] } });

describe('success cases', () => {
  it('passes code with no directive', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'harness.config.json': CONFIG, 'src/a.ts': 'export const a = 1;\n' });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    '// eslint-disable-next-line no-console',
    '/* oxlint-disable */',
    '// oxlint-disable-line',
    '// fallow-ignore-next-line unused-export',
    '// fallow-ignore-file',
    '// fallow-override-threshold-next-line maxCyclomatic=30',
  ])('fails on %s', async (directive) => {
    // ARRANGE
    const files = { 'harness.config.json': CONFIG, 'src/a.ts': `${directive}\nexport const a = 1;\n` };
    const { ctx, violations } = makeCtx(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HCODE-002 [no-suppression-directives])');
  });
});

describe('edge cases', () => {
  it('skips files the config exempts and files outside sourceGlobs', async () => {
    // ARRANGE
    const files = {
      'harness.config.json': CONFIG,
      'src/legacy/old.ts': '// eslint-disable\n',
      'scripts/tool.ts': '// eslint-disable\n',
    };
    const { ctx, violations } = makeCtx(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('defaults to src/**/*.ts when the project has no harness.config.json', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ 'src/a.ts': '// eslint-disable-next-line\n' });
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toHaveLength(1);
  });
});
