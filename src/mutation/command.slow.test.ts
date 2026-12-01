import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { mutationRunnerConfig } from '../integrations/mutation/template';
import { gitEnv } from '../verify/git-env';
import { gitCommonDir } from '../verify/git-facts';
import { harnessLockPath, withTestLock } from '../verify/test-lock';
import { mutationCommand, type MutationIo } from './command';

// Real fallow over a real git repository with real worktrees. Nothing is stubbed: the run mutates a small
// project, the cache lands in the git common directory, and the lock is the real folder lock.

const MODULES = path.resolve('node_modules');
const SLOW = 90_000;

let repo: string;
let extra: string[];
let out: string[];
let err: string[];

const git = (cwd: string, ...args: string[]): void => {
  execFileSync('git', args, { cwd, stdio: 'ignore', env: gitEnv() });
};

const write = (cwd: string, files: Record<string, string>): void => {
  for (const [file, contents] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(cwd, file)), { recursive: true });
    writeFileSync(path.join(cwd, file), contents);
  }
};

const io = (cwd: string, env: NodeJS.ProcessEnv = {}): MutationIo => ({
  cwd,
  env: { ...process.env, CI: '', ...env },
  stdout: (text) => out.push(text),
  stderr: (text) => err.push(text),
});

const ADD = 'export const add = (a: number, b: number): number => a + b;\n';
const STRONG = `import { expect, it } from 'vitest';
import { add } from './add';

it('adds', () => {
  expect(add(2, 3)).toBe(5);
  expect(add(-1, 1)).toBe(0);
});
`;
const WEAK = `import { expect, it } from 'vitest';
import { add } from './add';

it('runs', () => {
  expect(typeof add(2, 3)).toBe('number');
});
`;

const project = (config: Record<string, unknown>): Record<string, string> => ({
  'package.json': JSON.stringify({ name: 'fx', private: true, type: 'module' }),
  'tsconfig.json': JSON.stringify({ compilerOptions: { strict: true, module: 'ESNext', moduleResolution: 'Bundler' } }),
  'vitest.config.ts': "import { defineConfig } from 'vitest/config';\nexport default defineConfig({});\n",
  'vitest.mutation.config.ts': mutationRunnerConfig(),
  'harness.config.json': JSON.stringify(config),
  '.gitignore': 'node_modules\n',
});

function commitFeature(test: string, config: Record<string, unknown>): void {
  write(repo, project(config));
  git(repo, 'add', '.');
  git(repo, 'commit', '--quiet', '-m', 'base');
  git(repo, 'checkout', '--quiet', '-b', 'feature');
  write(repo, { 'src/add.ts': ADD, 'src/add.test.ts': test });
  git(repo, 'add', '.');
  git(repo, 'commit', '--quiet', '-m', 'feature');
}

beforeEach(() => {
  repo = mkdtempSync(path.join(tmpdir(), 'harness-mutation-'));
  extra = [];
  out = [];
  err = [];
  git(repo, 'init', '--quiet', '--initial-branch=main');
  git(repo, 'config', 'user.email', 'a@b.c');
  git(repo, 'config', 'user.name', 'tester');
  symlinkSync(MODULES, path.join(repo, 'node_modules'), 'junction');
});

afterEach(() => {
  for (const dir of [repo, ...extra]) rmSync(dir, { recursive: true, force: true });
});

describe('mutationCommand', () => {
  describe('success cases', () => {
    it(
      'mutates the changed code, reports the score, and keeps the cache in the git common directory',
      async () => {
        // ARRANGE
        commitFeature(STRONG, {});
        // ACT
        const code = await mutationCommand([], io(repo));
        // ASSERT
        expect(code).toBe(0);
        expect(out.join('')).toMatch(/Score 100\.0%/);
        expect(out.join('')).toContain('mutation (advisory)');
        expect(existsSync(path.join(gitCommonDir(repo) ?? '', 'harness-cache', 'fallow', 'mutation'))).toBe(true);
        expect(existsSync(path.join(repo, '.fallow'))).toBe(false);
      },
      SLOW,
    );

    it(
      'shares the cache between worktrees: the second worktree reuses the mutant results of the first',
      async () => {
        // ARRANGE
        commitFeature(STRONG, {});
        await mutationCommand([], io(repo));
        const second = `${repo}-second`;
        extra.push(second);
        git(repo, 'worktree', 'add', '--quiet', '--detach', second, 'feature');
        symlinkSync(MODULES, path.join(second, 'node_modules'), 'junction');
        out.length = 0;
        // ACT
        const code = await mutationCommand([], io(second));
        // ASSERT
        expect(code).toBe(0);
        expect(out.join('')).toMatch(/came from an earlier run/);
      },
      SLOW,
    );

    it(
      'passes the gate over the whole codebase when the tests kill every mutant',
      async () => {
        // ARRANGE
        commitFeature(STRONG, { mutationMinScore: 90 });
        // ACT
        const code = await mutationCommand(['--gate'], io(repo));
        // ASSERT
        expect(code).toBe(0);
        expect(out.join('')).toContain('✔ mutation gate');
      },
      SLOW,
    );
  });

  describe('failure cases', () => {
    it(
      'fails the gate when the score is under the threshold',
      async () => {
        // ARRANGE
        commitFeature(WEAK, { mutationMinScore: 90 });
        // ACT
        const code = await mutationCommand(['--gate'], io(repo));
        // ASSERT
        expect(code).toBe(1);
        expect(out.join('')).toContain('✖ mutation gate: the score is below 90%');
      },
      SLOW,
    );

    it(
      'does not block the advisory run on a low score',
      async () => {
        // ARRANGE
        commitFeature(WEAK, { mutationMinScore: 90 });
        // ACT
        const code = await mutationCommand([], io(repo));
        // ASSERT
        expect(code).toBe(0);
        expect(out.join('')).toMatch(/survived [1-9]/);
      },
      SLOW,
    );

    it('rejects an unknown argument with usage', async () => {
      // ARRANGE
      const args = ['--everything'];
      // ACT
      const code = await mutationCommand(args, io(repo));
      // ASSERT
      expect(code).toBe(2);
      expect(err.join('')).toContain('usage: typescript-ai-harness mutation [--gate]');
    });

    it('does not block the advisory run when fallow is not installed, and the gate fails', async () => {
      // ARRANGE
      rmSync(path.join(repo, 'node_modules'), { recursive: true, force: true });
      // ACT
      const advisory = await mutationCommand([], io(repo));
      const gate = await mutationCommand(['--gate'], io(repo));
      // ASSERT
      expect(advisory).toBe(0);
      expect(gate).toBe(1);
      expect(err.join('')).toContain('fallow is not installed');
    });
  });

  describe('edge cases', () => {
    it(
      'serialises runs through the mutation lock: a run that waits past the cap gives up without blocking',
      async () => {
        // ARRANGE
        commitFeature(STRONG, { mutationTimeBudgetSeconds: 1 });
        const lock = harnessLockPath(repo, gitCommonDir(repo), 'mutation');
        let result = -1;
        // ACT
        await withTestLock({ lock, branch: 'other', kind: 'mutation', log: () => undefined }, async () => {
          result = await mutationCommand([], io(repo));
        });
        // ASSERT
        expect(result).toBe(0);
        expect(err.join('')).toContain('mutation lock: waiting for other');
        expect(err.join('')).toContain('timed out');
        expect(out.join('')).not.toContain('Score');
      },
      SLOW,
    );

    it(
      'stops at the time cap, reports the pending mutants and still passes',
      async () => {
        // ARRANGE
        commitFeature(STRONG, { mutationTimeBudgetSeconds: 1 });
        const many = Array.from(
          { length: 80 },
          (_, i) => `export const f${i} = (a: number): number => a * ${i + 2} + ${i + 1};`,
        );
        write(repo, {
          'src/many.ts': `${many.join('\n')}\n`,
          'src/many.test.ts': `import { expect, it } from 'vitest';\nimport * as m from './many';\n\nit('computes', () => {\n${many.map((_, i) => `  expect(m.f${i}(1)).toBe(${i + 2 + i + 1});`).join('\n')}\n});\n`,
        });
        git(repo, 'add', '.');
        git(repo, 'commit', '--quiet', '-m', 'many');
        // ACT
        const code = await mutationCommand([], io(repo));
        // ASSERT
        expect(code).toBe(0);
        expect(out.join('')).toMatch(/pending [1-9]\d* +partial \(time-budget\)/);
      },
      SLOW,
    );
  });
});
