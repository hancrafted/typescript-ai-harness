import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { vitestBuildConfig, vitestConfig, vitestSetup, vitestSlowConfig } from './template';

const REPOSITORY_ROOT = path.join(import.meta.dirname, '..', '..', '..');

describe('success cases', () => {
  describe('vitestSetup', () => {
    it('matches the setup file this repository runs its own tests with', () => {
      // ARRANGE
      const own = readFileSync(path.join(REPOSITORY_ROOT, 'vitest.setup.ts'), 'utf8');
      // ACT
      const generated = vitestSetup();
      // ASSERT
      expect(generated).toBe(own);
    });
  });
});

describe('failure cases', () => {
  describe('vitestSetup', () => {
    it('lists the variable that makes git act on another repository', () => {
      // ARRANGE
      const required = ["'GIT_DIR'", "'GIT_WORK_TREE'", "'GIT_INDEX_FILE'", "'GIT_COMMON_DIR'"];
      // ACT
      const generated = vitestSetup();
      // ASSERT
      for (const name of required) expect(generated).toContain(name);
    });
  });
});

describe('edge cases', () => {
  describe('vitest configs', () => {
    it.each([
      ['unit', vitestConfig],
      ['slow', vitestSlowConfig],
      ['build', vitestBuildConfig],
    ])('runs the %s lane through the setup file', (_lane, config) => {
      // ARRANGE
      const expected = "setupFiles: ['./vitest.setup.ts']";
      // ACT
      const generated = config();
      // ASSERT
      expect(generated).toContain(expected);
    });
  });
});
