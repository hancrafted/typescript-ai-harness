import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apply } from './apply';
import { summarize } from './summary';
import { runGit } from './test-git';
import type { Action, Exec } from './types';

let cwd: string;

let asset: string;

let exec: Exec;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-target-'));
  asset = mkdtempSync(join(tmpdir(), 'harness-asset-'));
  exec = vi.fn(async () => undefined);
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
  rmSync(asset, { recursive: true, force: true });
});

const run = async (actions: Action[], dryRun = false): Promise<void> => {
  await apply(actions, { cwd, exec, dryRun });
};

const abs = (relative: string): string => join(cwd, relative);

describe('success cases', () => {
  describe('apply — copyAsset', () => {
    it('recursively copies a file tree into the Target', async () => {
      // ARRANGE
      mkdirSync(join(asset, 'adrs'), { recursive: true });
      writeFileSync(join(asset, 'adrs', 'GEN-001.md'), '# one');
      writeFileSync(join(asset, 'top.txt'), 'top');

      // ACT
      await run([{ kind: 'copyAsset', from: asset, to: '.archgate' }]);

      // ASSERT
      expect(readFileSync(abs('.archgate/adrs/GEN-001.md'), 'utf8')).toBe('# one');
      expect(readFileSync(abs('.archgate/top.txt'), 'utf8')).toBe('top');
    });

    it('runs the real overwrite on a self-apply-shaped action (from asset → to .archgate, #48)', async () => {
      // ARRANGE
      mkdirSync(join(asset, 'core-bundle', 'adrs'), { recursive: true });
      writeFileSync(join(asset, 'core-bundle', 'adrs', 'GEN-001.md'), '# from asset');
      mkdirSync(abs('.archgate/adrs'), { recursive: true });
      writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# stale canonical');

      // ACT
      await run([
        { kind: 'copyAsset', from: join(asset, 'core-bundle', 'adrs', 'GEN-001.md'), to: '.archgate/adrs/GEN-001.md' },
      ]);

      // ASSERT
      expect(readFileSync(abs('.archgate/adrs/GEN-001.md'), 'utf8')).toBe('# from asset');
    });
  });

  describe('apply — symlink', () => {
    const linkAction: Action = {
      kind: 'symlink',
      path: '.claude/rules/GEN-001.md',
      target: '../../.archgate/adrs/GEN-001.md',
    };

    const seedCanonical = (): void => {
      mkdirSync(abs('.archgate/adrs'), { recursive: true });
      writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# canonical');
    };

    it('creates a REAL relative symlink, not a copied file', async () => {
      // ARRANGE
      seedCanonical();

      await run([linkAction]);

      // ACT
      const link = abs('.claude/rules/GEN-001.md');
      // ASSERT
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
      expect(readlinkSync(link)).toBe('../../.archgate/adrs/GEN-001.md');
      expect(readFileSync(link, 'utf8')).toBe('# canonical');
    });

    it('replaces a stale regular file at the link path with a symlink', async () => {
      // ARRANGE
      seedCanonical();
      mkdirSync(abs('.claude/rules'), { recursive: true });
      writeFileSync(abs('.claude/rules/GEN-001.md'), 'stale copied body');

      // ACT
      await run([linkAction]);

      // ASSERT
      expect(lstatSync(abs('.claude/rules/GEN-001.md')).isSymbolicLink()).toBe(true);
    });
  });

  describe('apply — ensureGitRepo', () => {
    it('inits a git repo when the Target is not inside one (archgate needs a work tree)', async () => {
      // ARRANGE
      await run([]);

      // ACT
      const actual = exec;
      // ASSERT
      expect(actual).toHaveBeenCalledWith('git', ['init', '--quiet'], { cwd });
    });

    it('does not init under --dry-run — it only previews the intent', async () => {
      // ARRANGE
      await run([], true);

      // ACT
      const actual = exec;
      // ASSERT
      expect(actual).not.toHaveBeenCalled();
      expect(existsSync(abs('.git'))).toBe(false);
    });
  });

  describe('apply — dry-run touches nothing', () => {
    it('previews copyAsset and symlink but writes neither', async () => {
      // ARRANGE
      writeFileSync(join(asset, 'f.txt'), 'x');
      const actions: Action[] = [
        { kind: 'copyAsset', from: asset, to: 'bundle' },
        { kind: 'symlink', path: '.claude/rules/GEN-001.md', target: '../../.archgate/adrs/GEN-001.md' },
      ];

      // ACT
      await run(actions, true);

      // ASSERT
      expect(existsSync(abs('bundle'))).toBe(false);
      expect(existsSync(abs('.claude/rules/GEN-001.md'))).toBe(false);

      const lines = summarize(actions);
      expect(lines.some((line) => line.includes('bundle'))).toBe(true);
      expect(lines.some((line) => line.includes('.claude/rules/GEN-001.md'))).toBe(true);
    });
  });
});

describe('failure cases', () => {
  describe('apply — symlink', () => {
    const linkAction: Action = {
      kind: 'symlink',
      path: '.claude/rules/GEN-001.md',
      target: '../../.archgate/adrs/GEN-001.md',
    };

    const seedCanonical = (): void => {
      mkdirSync(abs('.archgate/adrs'), { recursive: true });
      writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# canonical');
    };

    it('fails loudly when the link path cannot be replaced, never copying instead', async () => {
      // ARRANGE
      seedCanonical();
      mkdirSync(abs('.claude/rules/GEN-001.md'), { recursive: true });
      writeFileSync(abs('.claude/rules/GEN-001.md/inner.txt'), 'blocks the removal');
      // ACT
      const attempt = run([linkAction]);
      // ASSERT
      await expect(attempt).rejects.toThrow(/symlink .* failed/i);
      expect(lstatSync(abs('.claude/rules/GEN-001.md')).isDirectory()).toBe(true);
    });

    it('aborts loudly when the link directory cannot be created, leaving no fallback file', async () => {
      // ARRANGE
      writeFileSync(abs('blocker'), 'i am a file');

      // ACT
      // ASSERT
      await expect(run([{ kind: 'symlink', path: 'blocker/GEN-001.md', target: '../x.md' }])).rejects.toThrow(
        /symlink .* failed/i,
      );

      expect(existsSync(abs('blocker/GEN-001.md'))).toBe(false);
      expect(readFileSync(abs('blocker'), 'utf8')).toBe('i am a file');
    });
  });
});

describe('edge cases', () => {
  describe('apply — copyAsset', () => {
    it('overwrites an existing file on re-run (Tool-owned bundle, ADR-0010 §4)', async () => {
      // ARRANGE
      writeFileSync(join(asset, 'f.txt'), 'fresh');
      mkdirSync(abs('bundle'), { recursive: true });
      writeFileSync(abs('bundle/f.txt'), 'stale');

      // ACT
      await run([{ kind: 'copyAsset', from: asset, to: 'bundle' }]);

      // ASSERT
      expect(readFileSync(abs('bundle/f.txt'), 'utf8')).toBe('fresh');
    });
  });

  describe('apply — symlink', () => {
    const linkAction: Action = {
      kind: 'symlink',
      path: '.claude/rules/GEN-001.md',
      target: '../../.archgate/adrs/GEN-001.md',
    };

    const seedCanonical = (): void => {
      mkdirSync(abs('.archgate/adrs'), { recursive: true });
      writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# canonical');
    };

    it('is idempotent — a re-run replaces the link without EEXIST', async () => {
      // ARRANGE
      seedCanonical();

      // ACT
      await run([linkAction]);
      // ASSERT
      await expect(run([linkAction])).resolves.toBeUndefined();

      expect(lstatSync(abs('.claude/rules/GEN-001.md')).isSymbolicLink()).toBe(true);
    });
  });

  describe('apply — ensureGitRepo', () => {
    it('skips git init when the Target is already inside a work tree', async () => {
      // ARRANGE
      runGit(cwd, 'init', '--quiet');

      // ACT
      await run([]);

      // ASSERT
      expect(exec).not.toHaveBeenCalledWith('git', ['init', '--quiet'], { cwd });
    });
  });
});
