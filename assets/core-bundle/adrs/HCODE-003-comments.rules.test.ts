/// <reference path="../rules.d.ts" />

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-003-comments.rules';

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

const rule = ruleSet.rules['no-comments'];
const ADR_MD = readFileSync(new URL('./HCODE-003-comments.md', import.meta.url), 'utf8');
const CONFIG = JSON.stringify({ sourceGlobs: ['src/**/*.ts'], jsdocGlobs: ['src/index.ts'] });

const filesWith = (source: string, path = 'src/a.ts') => ({
  'harness.config.json': CONFIG,
  '.archgate/adrs/HCODE-003-comments.md': ADR_MD,
  [path]: source,
});

describe('success cases', () => {
  it.each([
    ['code with no comment', 'export const a = 1;\n'],
    ['bare test markers', "it('x', () => {\n  // ARRANGE\n  // ACT\n  // ASSERT\n});\n"],
    ['a bare ts-expect-error', '// @ts-expect-error\nconst a: number = "x";\n'],
    ['a pointer marker', '// decision: HCODE-003 §1\nexport const a = 1;\n'],
    ['a comment-like string', "export const url = 'http://example.test/*not*/';\n"],
  ])('passes %s', async (_label, source) => {
    // ARRANGE
    const { ctx, violations } = makeCtx(filesWith(source));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('allows JSDoc on an export in a jsdocGlobs file', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx(filesWith('/** Adds. */\nexport const add = 1;\n', 'src/index.ts'));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([
    ['a line comment', 'const a = 1; // explain\n'],
    ['JSDoc on an export outside jsdocGlobs', '/** Adds. */\nexport const add = 1;\n'],
    ['a marker with trailing text', "it('x', () => {\n  // ARRANGE the inputs\n});\n"],
    ['a file header', '// This module does things.\nexport const a = 1;\n'],
  ])('fails %s', async (_label, source) => {
    // ARRANGE
    const { ctx, violations } = makeCtx(filesWith(source));
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toContain('(HCODE-003 [no-comments])');
  });

  it('fails when the ADR registry table and the rule differ', async () => {
    // ARRANGE
    const files = filesWith('export const a = 1;\n');
    files['.archgate/adrs/HCODE-003-comments.md'] = ADR_MD.replace(
      '`/// <reference … />`',
      '`/// <reference … />`, `// @vitest-environment`',
    );
    const { ctx, violations } = makeCtx(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(messagesOf(violations)).toMatch(/registry table and the rule's registry differ/);
  });
});

describe('edge cases', () => {
  it('leaves suppression directives to HCODE-002 and skips fixtures', async () => {
    // ARRANGE
    const files = {
      ...filesWith('// eslint-disable-next-line\nexport const a = 1;\n'),
      'src/fixtures/x.ts': '// prose\n',
    };
    const { ctx, violations } = makeCtx(files);
    // ACT
    await rule.check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
