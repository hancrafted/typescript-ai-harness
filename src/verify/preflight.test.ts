import { describe, expect, it } from 'vitest';

import { findViolations, HEALTHY_CHECKOUT, violationLines } from './preflight';

describe('success cases', () => {
  describe('findViolations', () => {
    it('passes a healthy checkout', () => {
      // ARRANGE
      // ACT
      const actual = findViolations(HEALTHY_CHECKOUT);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it.each([
      ['node-modules-symlink', { nodeModules: 'symlink' as const }],
      ['node-modules-missing', { nodeModules: 'missing' as const }],
      ['husky-missing', { huskyMissing: true }],
      ['core-bare', { coreBare: true }],
      ['core-symlinks-disabled', { coreSymlinksDisabled: true }],
      ['claude-rules-not-links', { claudeRulesNotLinks: ['HADR-001.md'] }],
    ])('names %s with a problem and a fix', (id, change) => {
      // ARRANGE
      // ACT
      const [violation, ...rest] = findViolations({ ...HEALTHY_CHECKOUT, ...change });
      // ASSERT
      expect(rest).toEqual([]);
      expect(violation?.id).toBe(id);
      expect(violation?.problem).not.toBe('');
      expect(violation?.fix).not.toBe('');
    });
  });

  describe('violationLines', () => {
    it('prints the id, the problem and the fix', () => {
      // ARRANGE
      // ACT
      const lines = violationLines(findViolations({ ...HEALTHY_CHECKOUT, coreBare: true }));
      // ASSERT
      expect(lines[0]).toContain('✖ preflight [core-bare]');
      expect(lines[0]).toContain('fix: Run `git config core.bare false`');
    });
  });
});

describe('failure cases', () => {
  describe('findViolations', () => {
    it('reports every violation at once', () => {
      // ARRANGE
      // ACT
      const ids = findViolations({ ...HEALTHY_CHECKOUT, coreBare: true, huskyMissing: true }).map((v) => v.id);
      // ASSERT
      expect(ids).toEqual(['husky-missing', 'core-bare']);
    });
  });
});

describe('edge cases', () => {
  describe('findViolations', () => {
    it('lists the entries that are not links', () => {
      // ARRANGE
      // ACT
      const [violation] = findViolations({ ...HEALTHY_CHECKOUT, claudeRulesNotLinks: ['A.md', 'B.md'] });
      // ASSERT
      expect(violation?.problem).toContain('A.md, B.md');
    });
  });
});
