import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { verifyCommand, type VerifyIo } from './command';
import { gitEnv } from './git-env';

let dir: string;

let out: string[];

let err: string[];

const git = (...args: string[]): void => {
  execFileSync('git', args, { cwd: dir, stdio: 'ignore', env: gitEnv() });
};

const io = (): VerifyIo => ({
  cwd: dir,
  env: { CI: 'true' },
  print: (text) => out.push(text),
  printError: (text) => err.push(text),
  readPushRefs: async () => '',
});

function project(scripts: Record<string, string>): void {
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'fixture', scripts }));
  mkdirSync(path.join(dir, 'node_modules'));
}

function stage(file: string): void {
  writeFileSync(path.join(dir, file), 'content\n');
  git('add', file);
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'harness-verify-cmd-'));
  out = [];
  err = [];
  git('init', '--quiet', '--initial-branch=main');
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const ok = 'node -e "console.log(1)"';

describe('success cases', () => {
  describe('verifyCommand', () => {
    it('prints the phases of a plan with --dry-run and runs nothing', async () => {
      // ARRANGE
      project({});
      // ACT
      const actual = await verifyCommand(['verify', '--dry-run'], io());
      // ASSERT
      expect(actual).toBe(0);
      expect(out).toContain('  phase 1: archgate, docs, format');
      expect(out).toContain('verify (with preflight)');
    });
  });
});

describe('failure cases', () => {
  describe('verifyCommand', () => {
    it('rejects an unknown plan with usage and exit code 2', async () => {
      // ARRANGE
      // ACT
      const actual = await verifyCommand(['deploy'], io());
      // ASSERT
      expect(actual).toBe(2);
      expect(err.join('\n')).toContain(
        'usage: typescript-ai-harness verify <quick|commit|verify|push|static|unit|nightly>',
      );
    });

    it('fails the plan when a Step fails, with its output', async () => {
      // ARRANGE
      project({ 'check:docs': 'node -e "console.error(\'bad frontmatter\'); process.exit(1)"' });
      // ACT
      stage('README.md');
      // ASSERT
      expect(await verifyCommand(['commit'], io())).toBe(1);
      expect(out.join('\n')).toContain('bad frontmatter');
      expect(out.join('\n')).toContain('✖ verify:commit: FAIL in docs');
    });

    it('stops at the preflight with the fix, before any Step runs', async () => {
      // ARRANGE
      project({ 'check:docs': ok });
      rmSync(path.join(dir, 'node_modules'), { recursive: true });
      // ACT
      stage('README.md');
      // ASSERT
      expect(await verifyCommand(['commit'], io())).toBe(1);
      expect(err.join('\n')).toContain('preflight [node-modules-missing]');
      expect(out.join('\n')).not.toContain('✔ docs');
    });

    it('reports a malformed harness.config.json step instead of running without it', async () => {
      // ARRANGE
      project({});
      // ACT
      writeFileSync(path.join(dir, 'harness.config.json'), JSON.stringify({ extraVerifySteps: [{ name: 'x' }] }));
      // ASSERT
      expect(await verifyCommand(['verify', '--dry-run'], io())).toBe(1);
      expect(err.join('\n')).toContain('extraVerifySteps[0]');
    });
  });
});

describe('edge cases', () => {
  describe('verifyCommand', () => {
    it('runs the docs lane for a docs-only commit and skips what the Target lacks', async () => {
      // ARRANGE
      project({ 'check:docs': ok, lint: 'node -e "process.exit(1)"' });
      // ACT
      stage('README.md');
      // ASSERT
      expect(await verifyCommand(['commit'], io())).toBe(0);
      const text = out.join('\n');
      expect(text).toContain('docs-only change: running the docs lane only');
      expect(text).toContain('✔ docs');
      expect(text).toContain('○ archgate skipped (archgate is not installed)');
      expect(text).not.toMatch(/typecheck|✖/);
      expect(text).toContain('✔ verify:commit: PASS');
    });
  });
});
