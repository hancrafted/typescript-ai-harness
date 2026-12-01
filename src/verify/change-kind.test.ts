import { describe, expect, it } from 'vitest';

import { changeKind, globMatcher, touches } from './change-kind';

describe('changeKind', () => {
  it('is docs-only when every path is Markdown, at any depth', () => {
    expect(changeKind(['README.md', 'docs/agents/issue-tracker.md', '.archgate/adrs/HADR-001.md']).docsOnly).toBe(true);
  });

  it('is not docs-only when one path is not Markdown', () => {
    expect(changeKind(['README.md', 'src/index.ts']).docsOnly).toBe(false);
  });

  it('is not docs-only for an empty change set', () => {
    expect(changeKind([]).docsOnly).toBe(false);
  });
});

describe('globMatcher', () => {
  it('matches ** across folders and * within one segment', () => {
    expect(globMatcher('src/**').test('src/a/b.ts')).toBe(true);
    expect(globMatcher('src/*.ts').test('src/a/b.ts')).toBe(false);
    expect(globMatcher('**/*.md').test('a.md')).toBe(true);
  });

  it('escapes regular expression characters of the glob', () => {
    expect(globMatcher('a.b').test('axb')).toBe(false);
  });
});

describe('touches', () => {
  it('is true when any path matches any glob', () => {
    expect(touches(['docs/a.md', 'package.json'], ['src/**', 'package.json'])).toBe(true);
    expect(touches(['docs/a.md'], ['src/**'])).toBe(false);
    expect(touches(['src/a.ts'], [])).toBe(false);
  });
});
