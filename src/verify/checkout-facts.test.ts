import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { readCheckoutFacts } from './checkout-facts';
import { gitEnv } from './git-env';
import { findViolations } from './preflight';

let dir: string;

const git = (...args: string[]): void => {
  execFileSync('git', args, { cwd: dir, stdio: 'ignore', env: gitEnv() });
};

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'harness-checkout-'));
  git('init', '--quiet');
  mkdirSync(path.join(dir, 'node_modules'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const ids = (): string[] => findViolations(readCheckoutFacts(dir)).map((violation) => violation.id);

describe('success cases', () => {
  describe('readCheckoutFacts', () => {
    it('passes when husky points git at its hooks folder', () => {
      // ARRANGE
      mkdirSync(path.join(dir, '.husky', '_'), { recursive: true });
      // ACT
      git('config', 'core.hooksPath', '.husky/_');
      // ASSERT
      expect(ids()).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('readCheckoutFacts', () => {
    it('fails a symlinked node_modules', () => {
      // ARRANGE
      rmSync(path.join(dir, 'node_modules'), { recursive: true });
      mkdirSync(path.join(dir, 'elsewhere'));
      // ACT
      symlinkSync(path.join(dir, 'elsewhere'), path.join(dir, 'node_modules'), 'junction');
      // ASSERT
      expect(ids()).toEqual(['node-modules-symlink']);
    });

    it('fails a missing node_modules', () => {
      // ARRANGE
      rmSync(path.join(dir, 'node_modules'), { recursive: true });
      // ACT
      const actual = ids();
      // ASSERT
      expect(actual).toEqual(['node-modules-missing']);
    });

    it('fails when the project uses husky and git does not run its hooks', () => {
      // ARRANGE
      mkdirSync(path.join(dir, '.husky'));
      // ACT
      const actual = ids();
      // ASSERT
      expect(actual).toEqual(['husky-missing']);
    });

    it('fails core.bare=true', () => {
      // ARRANGE
      git('config', 'core.bare', 'true');
      // ACT
      const actual = ids();
      // ASSERT
      expect(actual).toContain('core-bare');
    });

    it('fails core.symlinks=false', () => {
      // ARRANGE
      git('config', 'core.symlinks', 'false');
      // ACT
      const actual = ids();
      // ASSERT
      expect(actual).toEqual(['core-symlinks-disabled']);
    });

    it('fails .claude/rules entries that are plain files, and accepts real links', () => {
      // ARRANGE
      const rules = path.join(dir, '.claude', 'rules');
      mkdirSync(rules, { recursive: true });
      writeFileSync(path.join(dir, 'adr.md'), '# adr\n');
      // ACT
      symlinkSync(path.join(dir, 'adr.md'), path.join(rules, 'linked.md'));
      // ASSERT
      expect(ids()).toEqual([]);
      writeFileSync(path.join(rules, 'copied.md'), '# copy\n');
      const violation = findViolations(readCheckoutFacts(dir)).find((found) => found.id === 'claude-rules-not-links');
      expect(violation?.problem).toContain('copied.md');
      expect(violation?.problem).not.toContain('linked.md');
    });
  });
});

describe('edge cases', () => {
  describe('readCheckoutFacts', () => {
    it('reads a healthy checkout without husky as healthy', () => {
      // ARRANGE
      // ACT
      const actual = ids();
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});
