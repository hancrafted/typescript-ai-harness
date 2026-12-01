import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { apply } from './apply';
import { summarize } from './summary';
import type { Action, Exec } from './types';

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return { ...actual, symlinkSync: vi.fn(actual.symlinkSync) };
});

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

describe('apply — copyAsset', () => {
  it('recursively copies a file tree into the Target', async () => {
    mkdirSync(join(asset, 'adrs'), { recursive: true });
    writeFileSync(join(asset, 'adrs', 'GEN-001.md'), '# one');
    writeFileSync(join(asset, 'top.txt'), 'top');

    await run([{ kind: 'copyAsset', from: asset, to: '.archgate' }]);

    expect(readFileSync(abs('.archgate/adrs/GEN-001.md'), 'utf8')).toBe('# one');
    expect(readFileSync(abs('.archgate/top.txt'), 'utf8')).toBe('top');
  });

  it('overwrites an existing file on re-run (Tool-owned bundle, ADR-0010 §4)', async () => {
    writeFileSync(join(asset, 'f.txt'), 'fresh');
    mkdirSync(abs('bundle'), { recursive: true });
    writeFileSync(abs('bundle/f.txt'), 'stale');

    await run([{ kind: 'copyAsset', from: asset, to: 'bundle' }]);

    expect(readFileSync(abs('bundle/f.txt'), 'utf8')).toBe('fresh');
  });

  it('runs the real overwrite on a self-apply-shaped action (from asset → to .archgate, #48)', async () => {
    mkdirSync(join(asset, 'core-bundle', 'adrs'), { recursive: true });
    writeFileSync(join(asset, 'core-bundle', 'adrs', 'GEN-001.md'), '# from asset');
    mkdirSync(abs('.archgate/adrs'), { recursive: true });
    writeFileSync(abs('.archgate/adrs/GEN-001.md'), '# stale canonical');

    await run([
      { kind: 'copyAsset', from: join(asset, 'core-bundle', 'adrs', 'GEN-001.md'), to: '.archgate/adrs/GEN-001.md' },
    ]);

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
    seedCanonical();

    await run([linkAction]);

    const link = abs('.claude/rules/GEN-001.md');
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(readlinkSync(link)).toBe('../../.archgate/adrs/GEN-001.md');
    expect(readFileSync(link, 'utf8')).toBe('# canonical');
  });

  it('is idempotent — a re-run replaces the link without EEXIST', async () => {
    seedCanonical();

    await run([linkAction]);
    await expect(run([linkAction])).resolves.toBeUndefined();

    expect(lstatSync(abs('.claude/rules/GEN-001.md')).isSymbolicLink()).toBe(true);
  });

  it('replaces a stale regular file at the link path with a symlink', async () => {
    seedCanonical();
    mkdirSync(abs('.claude/rules'), { recursive: true });
    writeFileSync(abs('.claude/rules/GEN-001.md'), 'stale copied body');

    await run([linkAction]);

    expect(lstatSync(abs('.claude/rules/GEN-001.md')).isSymbolicLink()).toBe(true);
  });

  it('fails loudly when symlinkSync itself errors (e.g. Windows w/o Developer Mode), never copying instead', async () => {
    seedCanonical();
    const eperm = Object.assign(new Error('operation not permitted, symlink'), { code: 'EPERM' });
    vi.mocked(symlinkSync).mockImplementationOnce(() => {
      throw eperm;
    });

    await expect(run([linkAction])).rejects.toThrow(/symlink .* failed/i);

    expect(existsSync(abs('.claude/rules/GEN-001.md'))).toBe(false);
  });

  it('aborts loudly when the link directory cannot be created, leaving no fallback file', async () => {
    writeFileSync(abs('blocker'), 'i am a file');

    await expect(run([{ kind: 'symlink', path: 'blocker/GEN-001.md', target: '../x.md' }])).rejects.toThrow(
      /symlink .* failed/i,
    );

    expect(existsSync(abs('blocker/GEN-001.md'))).toBe(false);
    expect(readFileSync(abs('blocker'), 'utf8')).toBe('i am a file');
  });
});

describe('apply — ensureGitRepo', () => {
  it('inits a git repo when the Target is not inside one (archgate needs a work tree)', async () => {
    await run([]);

    expect(exec).toHaveBeenCalledWith('git', ['init', '--quiet'], { cwd });
  });

  it('skips git init when the Target is already inside a work tree', async () => {
    mkdirSync(abs('.git'));

    await run([]);

    expect(exec).not.toHaveBeenCalledWith('git', ['init', '--quiet'], { cwd });
  });

  it('does not init under --dry-run — it only previews the intent', async () => {
    await run([], true);

    expect(exec).not.toHaveBeenCalled();
    expect(existsSync(abs('.git'))).toBe(false);
  });
});

describe('apply — dry-run touches nothing', () => {
  it('previews copyAsset and symlink but writes neither', async () => {
    writeFileSync(join(asset, 'f.txt'), 'x');
    const actions: Action[] = [
      { kind: 'copyAsset', from: asset, to: 'bundle' },
      { kind: 'symlink', path: '.claude/rules/GEN-001.md', target: '../../.archgate/adrs/GEN-001.md' },
    ];

    await run(actions, true);

    expect(existsSync(abs('bundle'))).toBe(false);
    expect(existsSync(abs('.claude/rules/GEN-001.md'))).toBe(false);

    const lines = summarize(actions);
    expect(lines.some((line) => line.includes('bundle'))).toBe(true);
    expect(lines.some((line) => line.includes('.claude/rules/GEN-001.md'))).toBe(true);
  });
});
