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

describe('success cases', () => {
  describe('mergeJson', () => {
    it('creates the file when absent', async () => {
      // ARRANGE
      // ACT
      await go([{ kind: 'mergeJson', path: '.claude/settings.json', patch: { agent: 'a' } }]);
      // ASSERT
      const actual = JSON.parse(read('.claude/settings.json'));
      expect(actual).toEqual({ agent: 'a' });
    });

    it('keeps existing keys, merges nested objects, unions arrays, patch wins scalars', async () => {
      // ARRANGE
      seed('s.json', JSON.stringify({ keep: 1, agent: 'old', permissions: { allow: ['a'], deny: ['d'] } }));
      // ACT
      await go([{ kind: 'mergeJson', path: 's.json', patch: { agent: 'new', permissions: { allow: ['a', 'b'] } } }]);
      // ASSERT
      expect(JSON.parse(read('s.json'))).toEqual({
        keep: 1,
        agent: 'new',
        permissions: { allow: ['a', 'b'], deny: ['d'] },
      });
    });

    it('merges engines into package.json without losing other fields', async () => {
      // ARRANGE
      // ACT
      await go([{ kind: 'mergeJson', path: 'package.json', patch: { engines: { node: '>=24' } } }]);
      // ASSERT
      const actual = JSON.parse(read('package.json'));
      expect(actual).toEqual({ name: 'x', engines: { node: '>=24' } });
    });
  });

  describe('managedBlock', () => {
    const block = (body: string, comment: 'html' | 'hash' = 'html'): Action => ({
      kind: 'managedBlock',
      path: 'AGENTS.md',
      body,
      comment,
    });

    it('creates the file with the block', async () => {
      // ARRANGE
      // ACT
      await go([block('rules')]);
      // ASSERT
      const actual = read('AGENTS.md');
      expect(actual).toBe('<!-- harness:begin -->\n\nrules\n\n<!-- harness:end -->\n');
    });

    it('appends after existing text when no markers exist', async () => {
      // ARRANGE
      seed('AGENTS.md', '# Mine\n');
      // ACT
      await go([block('rules')]);
      // ASSERT
      expect(read('AGENTS.md')).toBe('# Mine\n\n<!-- harness:begin -->\n\nrules\n\n<!-- harness:end -->\n');
    });

    it('replaces only the content between the markers, on every run', async () => {
      // ARRANGE
      seed('AGENTS.md', 'top\n<!-- harness:begin -->\nold\n<!-- harness:end -->\nbottom\n');
      await go([block('new')]);
      // ACT
      await go([block('new')]);
      // ASSERT
      expect(read('AGENTS.md')).toBe('top\n<!-- harness:begin -->\n\nnew\n\n<!-- harness:end -->\nbottom\n');
    });

    it('uses hash markers for hook and ini files', async () => {
      // ARRANGE
      // ACT
      await go([{ kind: 'managedBlock', path: '.husky/pre-push', body: 'npm run verify', comment: 'hash' }]);
      // ASSERT
      const actual = read('.husky/pre-push');
      expect(actual).toBe('# harness:begin\nnpm run verify\n# harness:end\n');
    });
  });
});

describe('failure cases', () => {
  describe('mergeJson', () => {
    it('refuses to merge into invalid JSON and leaves the file alone', async () => {
      // ARRANGE
      seed('s.json', '{ nope');
      // ACT
      // ASSERT
      await expect(go([{ kind: 'mergeJson', path: 's.json', patch: { a: 1 } }])).rejects.toThrow(/not valid JSON/);
      expect(read('s.json')).toBe('{ nope');
    });
  });

  describe('managedBlock', () => {
    it('throws on an unpaired marker without touching the file', async () => {
      // ARRANGE
      seed('AGENTS.md', '<!-- harness:begin -->\nhalf\n');
      // ACT
      // ASSERT
      await expect(go([{ kind: 'managedBlock', path: 'AGENTS.md', body: 'x', comment: 'html' }])).rejects.toThrow(
        /unpaired/,
      );
      expect(read('AGENTS.md')).toBe('<!-- harness:begin -->\nhalf\n');
    });
  });
});

describe('edge cases', () => {
  describe('merge Actions', () => {
    it('writes nothing on dry run', async () => {
      // ARRANGE
      // ACT
      await go(
        [
          { kind: 'mergeJson', path: 's.json', patch: { a: 1 } },
          { kind: 'managedBlock', path: 'AGENTS.md', body: 'x', comment: 'html' },
        ],
        true,
      );
      // ASSERT
      const actual = existsSync(join(cwd, 's.json'));
      expect(actual).toBe(false);
      expect(existsSync(join(cwd, 'AGENTS.md'))).toBe(false);
    });
  });
});
