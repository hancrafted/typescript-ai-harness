import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { gitEnv } from './git-env';
import { currentBranch, detectBaseBranch, gitCommonDir, pushedRefsOf, readChanges } from './git-facts';

let dir: string;

const git = (...args: string[]): string =>
  execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: gitEnv(),
  }).trim();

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

describe('readChanges', () => {
  it('push: the paths changed since the merge-base with the default branch, and the pushed refs', () => {
    const base = git('rev-parse', 'HEAD');
    git('checkout', '--quiet', '-b', 'feature');
    commit('src/a.ts', 'second');
    commit('docs/b.md', 'third');
    const changes = readChanges({
      name: 'push',
      cwd: dir,
      baseBranch: 'main',
      pushStdin: 'refs/heads/feature abc refs/heads/feature 000\n',
    });
    expect(changes).toEqual({ mergeBase: base, paths: ['docs/b.md', 'src/a.ts'], pushedRefs: ['refs/heads/feature'] });
  });

  it('push: no merge-base when the default branch is unknown', () => {
    const changes = readChanges({ name: 'push', cwd: dir, baseBranch: 'nope', pushStdin: '' });
    expect(changes).toMatchObject({ mergeBase: null, paths: [] });
  });

  it('commit: the staged paths only', () => {
    writeFileSync(path.join(dir, 'staged.md'), 'x\n');
    writeFileSync(path.join(dir, 'unstaged.ts'), 'x\n');
    git('add', 'staged.md');
    expect(readChanges({ name: 'commit', cwd: dir, baseBranch: 'main', pushStdin: '' })).toEqual({
      paths: ['staged.md'],
    });
  });

  it('verify and quick: no change set', () => {
    expect(readChanges({ name: 'verify', cwd: dir, baseBranch: 'main', pushStdin: '' })).toEqual({});
  });
});

describe('git facts', () => {
  it('reads the branch, the common directory and the default branch', () => {
    expect(currentBranch(dir)).toBe('main');
    expect(path.basename(gitCommonDir(dir) ?? '')).toBe('.git');
    expect(detectBaseBranch(dir)).toBe('main');
  });

  it('reads the remote refs of the pre-push stdin', () => {
    expect(pushedRefsOf('refs/heads/a 1 refs/heads/main 2\n\nrefs/heads/b 3 refs/heads/b 4\n')).toEqual([
      'refs/heads/main',
      'refs/heads/b',
    ]);
    expect(pushedRefsOf('')).toEqual([]);
  });
});
