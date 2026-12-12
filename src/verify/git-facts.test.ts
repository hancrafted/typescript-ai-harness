import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { runGit } from '../test-git';
import { currentBranch, detectBaseBranch, gitCommonDir, pushedRefsOf, readChanges } from './git-facts';

let dir: string;

const git = (...args: string[]): string => runGit(dir, ...args);

const commit = (file: string, message: string): void => {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), `${message}\n`);
  git('add', file);
  git('commit', '--quiet', '-m', message);
};

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'harness-git-'));
  git('init', '--quiet', '--initial-branch=main');
  commit('README.md', 'first');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('success cases', () => {
  describe('readChanges', () => {
    it('commit: the staged paths only', () => {
      // ARRANGE
      writeFileSync(path.join(dir, 'staged.md'), 'x\n');
      writeFileSync(path.join(dir, 'unstaged.ts'), 'x\n');
      // ACT
      git('add', 'staged.md');
      // ASSERT
      expect(readChanges({ name: 'commit', cwd: dir, baseBranch: 'main', pushStdin: '' })).toEqual({
        paths: ['staged.md'],
      });
    });

    it('verify and quick: no change set', () => {
      // ARRANGE
      // ACT
      const actual = readChanges({ name: 'verify', cwd: dir, baseBranch: 'main', pushStdin: '' });
      // ASSERT
      expect(actual).toEqual({});
    });
  });

  describe('git facts', () => {
    it('reads the remote refs of the pre-push stdin', () => {
      // ARRANGE
      // ACT
      const actual = pushedRefsOf('refs/heads/a 1 refs/heads/main 2\n\nrefs/heads/b 3 refs/heads/b 4\n');
      // ASSERT
      expect(actual).toEqual(['refs/heads/main', 'refs/heads/b']);
      expect(pushedRefsOf('')).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('readChanges', () => {
    it('push: the paths changed since the merge-base with the default branch, and the pushed refs', () => {
      // ARRANGE
      const base = git('rev-parse', 'HEAD');
      git('checkout', '--quiet', '-b', 'feature');
      commit('src/a.ts', 'second');
      commit('docs/b.md', 'third');
      // ACT
      const changes = readChanges({
        name: 'push',
        cwd: dir,
        baseBranch: 'main',
        pushStdin: 'refs/heads/feature abc refs/heads/feature 000\n',
      });
      // ASSERT
      expect(changes).toEqual({
        mergeBase: base,
        paths: ['docs/b.md', 'src/a.ts'],
        pushedRefs: ['refs/heads/feature'],
      });
    });

    it('static, unit and build: the paths changed since the merge-base with the default branch', () => {
      // ARRANGE
      const mergeBase = git('rev-parse', 'HEAD');
      git('checkout', '--quiet', '-b', 'feature');
      commit('docs/b.md', 'second');
      const expected = { mergeBase, paths: ['docs/b.md'] };
      // ACT
      const actual = (['static', 'unit', 'build'] as const).map((name) =>
        readChanges({ name, cwd: dir, baseBranch: 'main', pushStdin: '' }),
      );
      // ASSERT
      expect(actual).toEqual([expected, expected, expected]);
    });

    it('static on the default branch itself: no changed paths, so the full run', () => {
      // ARRANGE
      const mergeBase = git('rev-parse', 'HEAD');
      // ACT
      const changes = readChanges({ name: 'static', cwd: dir, baseBranch: 'main', pushStdin: '' });
      // ASSERT
      expect(changes).toEqual({ mergeBase, paths: [] });
    });
  });

  describe('git facts', () => {
    it('reads the branch, the common directory and the default branch', () => {
      // ARRANGE
      // ACT
      const actual = currentBranch(dir);
      // ASSERT
      expect(actual).toBe('main');
      expect(path.basename(gitCommonDir(dir) ?? '')).toBe('.git');
      expect(detectBaseBranch(dir)).toBe('main');
    });
  });
});

describe('failure cases', () => {
  describe('readChanges', () => {
    it('push: no merge-base when the default branch is unknown', () => {
      // ARRANGE
      // ACT
      const changes = readChanges({ name: 'push', cwd: dir, baseBranch: 'nope', pushStdin: '' });
      // ASSERT
      expect(changes).toMatchObject({ mergeBase: null, paths: [] });
    });
  });
});
