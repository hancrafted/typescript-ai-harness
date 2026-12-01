import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { HARNESS_VERSION } from './harness-config';

describe('success cases', () => {
  describe('publish surface', () => {
    it('ships only the built bundle and the captured asset', () => {
      // ARRANGE
      // ACT
      const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
        files: string[];
      };
      // ASSERT
      expect(pkg.files).toEqual(['dist', 'assets']);
    });
  });
});

describe('failure cases', () => {
  describe('HARNESS_VERSION', () => {
    it('is a plain major.minor.patch, never empty, a range or a tag', () => {
      // ARRANGE
      const plainVersion = /^\d+\.\d+\.\d+$/;
      // ACT
      const actual = HARNESS_VERSION;
      // ASSERT
      expect(actual).toMatch(plainVersion);
    });
  });
});

describe('edge cases', () => {
  describe('HARNESS_VERSION', () => {
    it('tracks package.json, never a hand-copied literal', () => {
      // ARRANGE
      // ACT
      const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
      // ASSERT
      expect(HARNESS_VERSION).toBe(pkg.version);
    });
  });
});
