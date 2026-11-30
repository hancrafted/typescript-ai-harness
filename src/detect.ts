import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Detector, Facts, Finding, Host, PackageManager } from './facts';

const UNSUPPORTED_LOCKFILES: [string, PackageManager][] = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lock', 'bun'],
  ['bun.lockb', 'bun'],
];

const API_DEPENDENT = ['ts-jest', 'typedoc', 'vue-tsc', '@angular/core', '@angular/cli', 'next'];

const ESLINT_CONFIG = /^(eslint\.config\.[cm]?[jt]s|\.eslintrc(\..+)?)$/;

function git(cwd: string, args: string[]): string | undefined {
  const env = { ...process.env };
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE']) delete env[key];
  const result = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
  const out = result.stdout.trim();
  return result.status === 0 && out ? out : undefined;
}

function defaultBranch(cwd: string): string {
  const head = git(cwd, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
  if (head) return head.replace(/^origin\//, '');
  return git(cwd, ['config', 'init.defaultBranch']) ?? 'main';
}

const KNOWN_HOSTS: Record<string, Host> = {
  'github.com': 'github',
  'gitlab.com': 'gitlab',
  'bitbucket.org': 'bitbucket',
};

function hostOf(url: string | undefined): Host {
  if (!url) return 'none';
  const name = /^(?:[a-z+]+:\/\/)?(?:[^@/]+@)?([^/:]+)/i.exec(url)?.[1]?.toLowerCase() ?? '';
  return KNOWN_HOSTS[name] ?? 'other';
}

function packageManager(cwd: string): PackageManager {
  const found = UNSUPPORTED_LOCKFILES.find(([file]) => existsSync(join(cwd, file)));
  return found ? found[1] : 'npm';
}

function declaredDeps(cwd: string): string[] {
  try {
    const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as Record<string, unknown>;
    const groups = [pkg.dependencies, pkg.devDependencies];
    return groups.flatMap((g) => (g && typeof g === 'object' ? Object.keys(g) : []));
  } catch {
    return [];
  }
}

function existingHarness(cwd: string, deps: string[]): Finding[] {
  const found: Finding[] = [];
  if (existsSync(join(cwd, '.archgate'))) found.push({ where: '.archgate/', what: 'archgate harness' });
  for (const name of readdirSync(cwd).filter((n) => ESLINT_CONFIG.test(n))) {
    found.push({ where: name, what: 'ESLint config' });
  }
  const installed = deps.includes('typescript-eslint') || existsSync(join(cwd, 'node_modules', 'typescript-eslint'));
  if (installed) found.push({ where: 'typescript-eslint', what: 'installed package' });
  return found;
}

/** Real {@link Detector}: reads git, lockfiles, package.json and known harness files. Writes nothing. */
export const detect: Detector = async (cwd) => {
  const deps = declaredDeps(cwd);
  const facts: Facts = {
    defaultBranch: defaultBranch(cwd),
    packageManager: packageManager(cwd),
    host: hostOf(git(cwd, ['remote', 'get-url', 'origin'])),
    apiDependentTools: API_DEPENDENT.filter((tool) => deps.includes(tool)).sort(),
    existing: existingHarness(cwd, deps),
  };
  return facts;
};
