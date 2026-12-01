import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { mutationCommand, type MutationIo } from './command';

let cwd: string;

beforeEach(() => {
  cwd = mkdtempSync(path.join(tmpdir(), 'harness-mutation-env-'));
  mkdirSync(path.join(cwd, 'node_modules', 'fallow', 'bin'), { recursive: true });
  writeFileSync(
    path.join(cwd, 'node_modules', 'fallow', 'bin', 'fallow'),
    'process.stdout.write(`GIT_DIR=${process.env.GIT_DIR ?? "unset"} KEPT=${process.env.KEPT ?? "unset"}\\n`);\n',
  );
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

function collect(env: NodeJS.ProcessEnv): { io: MutationIo; out: string[] } {
  const out: string[] = [];
  return { io: { cwd, env, stdout: (text) => out.push(text), stderr: () => undefined }, out };
}

describe('success cases', () => {
  describe('mutationCommand', () => {
    it('starts fallow without the repository variables of the calling hook', async () => {
      // ARRANGE
      const { io, out } = collect({ CI: '1', GIT_DIR: '/hook/.git', KEPT: 'yes' });
      // ACT
      await mutationCommand(['--gate'], io);
      // ASSERT
      expect(out.join('')).toContain('GIT_DIR=unset KEPT=yes');
    });
  });
});

describe('failure cases', () => {
  describe('mutationCommand', () => {
    it('rejects an unknown argument with the usage line and exit code 2', async () => {
      // ARRANGE
      const { io } = collect({ CI: '1' });
      // ACT
      const code = await mutationCommand(['--nope'], io);
      // ASSERT
      expect(code).toBe(2);
    });
  });
});

describe('edge cases', () => {
  describe('mutationCommand', () => {
    it('fails the gate when fallow is not installed', async () => {
      // ARRANGE
      rmSync(path.join(cwd, 'node_modules'), { recursive: true, force: true });
      const { io } = collect({ CI: '1' });
      // ACT
      const code = await mutationCommand(['--gate'], io);
      // ASSERT
      expect(code).toBe(1);
    });
  });
});
