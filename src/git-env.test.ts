import { execFileSync } from 'node:child_process';

import { describe, expect, it } from 'vitest';

import { gitEnv } from './git-env';

const gitsOwnVariables = (): string[] =>
  execFileSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);

describe('success cases', () => {
  describe('gitEnv', () => {
    it('removes every variable that git names as repository-local', () => {
      // ARRANGE
      const polluted = Object.fromEntries(gitsOwnVariables().map((name) => [name, 'leaked']));
      // ACT
      const actual = gitEnv({ ...polluted, KEEP: 'yes' });
      // ASSERT
      expect(actual).toEqual({ KEEP: 'yes' });
    });
  });
});

describe('failure cases', () => {
  describe('gitEnv', () => {
    it('does not change the environment it reads', () => {
      // ARRANGE
      const source = { GIT_DIR: '/elsewhere/.git', KEEP: 'yes' };
      // ACT
      gitEnv(source);
      // ASSERT
      expect(source).toEqual({ GIT_DIR: '/elsewhere/.git', KEEP: 'yes' });
    });
  });
});

describe('edge cases', () => {
  describe('gitEnv', () => {
    it('reads the process environment by default', () => {
      // ARRANGE
      const marker = 'HARNESS_GIT_ENV_TEST_MARKER';
      process.env[marker] = 'present';
      // ACT
      const actual = gitEnv();
      // ASSERT
      delete process.env[marker];
      expect(actual[marker]).toBe('present');
    });
  });
});
