import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { apply } from './apply';
import type { Action } from './types';

let cwd: string;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-merge-'));
  mkdirSync(join(cwd, '.git'));
  writeFileSync(join(cwd, 'package.json'), '{"name":"x"}');
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const go = async (actions: Action[], dryRun = false): Promise<void> => {
  await apply(actions, { cwd, exec: async () => undefined, dryRun });
};
const read = (path: string): string => readFileSync(join(cwd, path), 'utf8');
const seed = (path: string, text: string): void => {
  mkdirSync(join(cwd, path, '..'), { recursive: true });
  writeFileSync(join(cwd, path), text);
};

describe('mergeJson — success cases', () => {
  it('creates the file when absent', async () => {
    await go([{ kind: 'mergeJson', path: '.claude/settings.json', patch: { agent: 'a' } }]);
    expect(JSON.parse(read('.claude/settings.json'))).toEqual({ agent: 'a' });
  });

  it('keeps existing keys, merges nested objects, unions arrays, patch wins scalars', async () => {
    seed('s.json', JSON.stringify({ keep: 1, agent: 'old', permissions: { allow: ['a'], deny: ['d'] } }));
    await go([{ kind: 'mergeJson', path: 's.json', patch: { agent: 'new', permissions: { allow: ['a', 'b'] } } }]);
    expect(JSON.parse(read('s.json'))).toEqual({
      keep: 1,
      agent: 'new',
      permissions: { allow: ['a', 'b'], deny: ['d'] },
    });
  });

  it('merges engines into package.json without losing other fields', async () => {
    await go([{ kind: 'mergeJson', path: 'package.json', patch: { engines: { node: '>=24' } } }]);
    expect(JSON.parse(read('package.json'))).toEqual({ name: 'x', engines: { node: '>=24' } });
  });
});

describe('mergeJson — failure cases', () => {
  it('refuses to merge into invalid JSON and leaves the file alone', async () => {
    seed('s.json', '{ nope');
    await expect(go([{ kind: 'mergeJson', path: 's.json', patch: { a: 1 } }])).rejects.toThrow(/not valid JSON/);
    expect(read('s.json')).toBe('{ nope');
  });
});

describe('managedBlock — success cases', () => {
  const block = (body: string, comment: 'html' | 'hash' = 'html'): Action => ({
    kind: 'managedBlock',
    path: 'AGENTS.md',
    body,
    comment,
  });

  // Markdown formatters (oxfmt, prettier) put a blank line around an HTML comment, so the html block carries them.
  it('creates the file with the block', async () => {
    await go([block('rules')]);
    expect(read('AGENTS.md')).toBe('<!-- harness:begin -->\n\nrules\n\n<!-- harness:end -->\n');
  });

  it('appends after existing text when no markers exist', async () => {
    seed('AGENTS.md', '# Mine\n');
    await go([block('rules')]);
    expect(read('AGENTS.md')).toBe('# Mine\n\n<!-- harness:begin -->\n\nrules\n\n<!-- harness:end -->\n');
  });

  it('replaces only the content between the markers, on every run', async () => {
    seed('AGENTS.md', 'top\n<!-- harness:begin -->\nold\n<!-- harness:end -->\nbottom\n');
    await go([block('new')]);
    await go([block('new')]);
    expect(read('AGENTS.md')).toBe('top\n<!-- harness:begin -->\n\nnew\n\n<!-- harness:end -->\nbottom\n');
  });

  it('uses hash markers for hook and ini files', async () => {
    await go([{ kind: 'managedBlock', path: '.husky/pre-push', body: 'npm run verify', comment: 'hash' }]);
    expect(read('.husky/pre-push')).toBe('# harness:begin\nnpm run verify\n# harness:end\n');
  });
});

describe('managedBlock — failure cases', () => {
  it('throws on an unpaired marker without touching the file', async () => {
    seed('AGENTS.md', '<!-- harness:begin -->\nhalf\n');
    await expect(go([{ kind: 'managedBlock', path: 'AGENTS.md', body: 'x', comment: 'html' }])).rejects.toThrow(
      /unpaired/,
    );
    expect(read('AGENTS.md')).toBe('<!-- harness:begin -->\nhalf\n');
  });
});

describe('merge Actions — edge cases', () => {
  it('writes nothing on dry run', async () => {
    await go(
      [
        { kind: 'mergeJson', path: 's.json', patch: { a: 1 } },
        { kind: 'managedBlock', path: 'AGENTS.md', body: 'x', comment: 'html' },
      ],
      true,
    );
    expect(existsSync(join(cwd, 's.json'))).toBe(false);
    expect(existsSync(join(cwd, 'AGENTS.md'))).toBe(false);
  });
});
