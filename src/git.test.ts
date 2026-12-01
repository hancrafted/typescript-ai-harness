import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { isInsideGitWorkTree } from './git';
import { runGit } from './test-git';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'harness-git-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('isInsideGitWorkTree', () => {
    it('is true when the directory itself is a repository root', () => {
      // ARRANGE
      runGit(root, 'init', '--quiet');
      // ACT
      const actual = isInsideGitWorkTree(root);
      // ASSERT
      expect(actual).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('isInsideGitWorkTree', () => {
    it('is false for a directory with no enclosing repo', () => {
      // ARRANGE
      // ACT
      const actual = isInsideGitWorkTree(root);
      // ASSERT
      expect(actual).toBe(false);
    });
  });
});

describe('edge cases', () => {
  describe('isInsideGitWorkTree', () => {
    it('is true for a subdirectory of a repo — so apply never nests a new repo', () => {
      // ARRANGE
      runGit(root, 'init', '--quiet');
      const sub = join(root, 'packages', 'app');
      mkdirSync(sub, { recursive: true });
      // ACT
      const actual = isInsideGitWorkTree(sub);
      // ASSERT
      expect(actual).toBe(true);
    });
  });
});
