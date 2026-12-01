import { describe, expect, it } from 'vitest';

import { findViolations, HEALTHY_CHECKOUT, violationLines } from './preflight';

describe('findViolations', () => {
  it('passes a healthy checkout', () => {
    expect(findViolations(HEALTHY_CHECKOUT)).toEqual([]);
  });

  it.each([
    ['node-modules-symlink', { nodeModules: 'symlink' as const }],
    ['node-modules-missing', { nodeModules: 'missing' as const }],
    ['husky-missing', { huskyMissing: true }],
    ['core-bare', { coreBare: true }],
    ['core-symlinks-disabled', { coreSymlinksDisabled: true }],
    ['claude-rules-not-links', { claudeRulesNotLinks: ['HADR-001.md'] }],
  ])('names %s with a problem and a fix', (id, change) => {
    const [violation, ...rest] = findViolations({ ...HEALTHY_CHECKOUT, ...change });
    expect(rest).toEqual([]);
    expect(violation?.id).toBe(id);
    expect(violation?.problem).not.toBe('');
    expect(violation?.fix).not.toBe('');
  });

  it('reports every violation at once', () => {
    const ids = findViolations({ ...HEALTHY_CHECKOUT, coreBare: true, huskyMissing: true }).map((v) => v.id);
    expect(ids).toEqual(['husky-missing', 'core-bare']);
  });

  it('lists the entries that are not links', () => {
    const [violation] = findViolations({ ...HEALTHY_CHECKOUT, claudeRulesNotLinks: ['A.md', 'B.md'] });
    expect(violation?.problem).toContain('A.md, B.md');
  });
});

describe('violationLines', () => {
  it('prints the id, the problem and the fix', () => {
    const lines = violationLines(findViolations({ ...HEALTHY_CHECKOUT, coreBare: true }));
    expect(lines[0]).toContain('✖ preflight [core-bare]');
    expect(lines[0]).toContain('fix: Run `git config core.bare false`');
  });
});
