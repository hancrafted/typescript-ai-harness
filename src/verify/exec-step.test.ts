import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { processExec } from './exec-step';
import type { Step } from './types';

let saved: string | undefined;

beforeEach(() => {
  saved = process.env.GIT_DIR;
});

afterEach(() => {
  if (saved === undefined) delete process.env.GIT_DIR;
  else process.env.GIT_DIR = saved;
});

const printGitDir: Step = {
  name: 'probe',
  command: process.execPath,
  args: ['-e', 'process.stdout.write(process.env.GIT_DIR ?? "unset")'],
  lane: 'always',
};

describe('success cases', () => {
  describe('processExec', () => {
    it('starts a step without the repository variables of the calling hook', async () => {
      // ARRANGE
      process.env.GIT_DIR = '/hook/.git';
      const exec = processExec(process.cwd(), () => 0);
      // ACT
      const run = await exec(printGitDir, undefined);
      // ASSERT
      expect(run.output).toBe('unset');
    });
  });
});

describe('failure cases', () => {
  describe('processExec', () => {
    it('reports the exit code of a failing step', async () => {
      // ARRANGE
      const failing: Step = { ...printGitDir, args: ['-e', 'process.exit(3)'] };
      const exec = processExec(process.cwd(), () => 0);
      // ACT
      const run = await exec(failing, undefined);
      // ASSERT
      expect(run.code).toBe(3);
    });
  });
});

describe('edge cases', () => {
  describe('processExec', () => {
    it('keeps the other variables of the calling process', async () => {
      // ARRANGE
      const keep: Step = { ...printGitDir, args: ['-e', 'process.stdout.write(process.env.PATH ? "path" : "none")'] };
      const exec = processExec(process.cwd(), () => 0);
      // ACT
      const run = await exec(keep, undefined);
      // ASSERT
      expect(run.output).toBe('path');
    });
  });
});
