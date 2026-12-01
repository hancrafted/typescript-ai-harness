import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Detector, Facts, Finding, Host, PackageManager, ZoneGlobs } from './facts';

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

type DepMap = Record<string, string>;

function readJson(path: string): Record<string, unknown> {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function asDepMap(value: unknown): DepMap {
  return value && typeof value === 'object' ? (value as DepMap) : {};
}

function declaredDeps(cwd: string): DepMap {
  const pkg = readJson(join(cwd, 'package.json'));
  return { ...asDepMap(pkg.dependencies), ...asDepMap(pkg.devDependencies) };
}

/** A tag such as `latest` names no version, so it counts as the newest: it is kept, never downgraded. */
const NEWEST = Number.MAX_SAFE_INTEGER;

function typescriptMajor(cwd: string, deps: DepMap): number | undefined {
  const installed = readJson(join(cwd, 'node_modules', 'typescript', 'package.json')).version;
  const spec = typeof installed === 'string' ? installed : deps.typescript;
  if (spec === undefined) return undefined;
  const major = /\d+/.exec(spec)?.[0];
  return major === undefined ? NEWEST : Number(major);
}

const DTS_ENABLED = /(?<![\w$])dts\s*:\s*(?!false\b)\S/;

function emitsDeclarations(configSource: string): boolean {
  const withoutComments = configSource.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  return DTS_ENABLED.test(withoutComments);
}

function tsupBuildsTypes(cwd: string, deps: DepMap): boolean {
  if (!('tsup' in deps)) return false;
  const configs = readdirSync(cwd).filter((name) => /^tsup\.config\.[cm]?[jt]s$/.test(name));
  const sources = configs.map((name) => readFileSync(join(cwd, name), 'utf8'));
  const scripts = JSON.stringify(readJson(join(cwd, 'package.json')).scripts ?? {});
  return sources.some(emitsDeclarations) || /--dts\b/.test(scripts);
}

function apiDependentTools(cwd: string, deps: DepMap): string[] {
  const found = API_DEPENDENT.filter((tool) => tool in deps);
  if (tsupBuildsTypes(cwd, deps)) found.push('tsup (dts)');
  return found.sort();
}

/** The project's own `zoneGlobs` (HDEP-003 §2); absent or malformed means the defaults apply. */
function zoneGlobs(cwd: string): ZoneGlobs | undefined {
  const value = readJson(join(cwd, 'harness.config.json')).zoneGlobs;
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as ZoneGlobs) : undefined;
}

function existingHarness(cwd: string, deps: DepMap): Finding[] {
  const found: Finding[] = [];
  if (existsSync(join(cwd, '.archgate'))) found.push({ where: '.archgate/', what: 'archgate harness' });
  for (const name of readdirSync(cwd).filter((n) => ESLINT_CONFIG.test(n))) {
    found.push({ where: name, what: 'ESLint config' });
  }
  const installed = 'typescript-eslint' in deps || existsSync(join(cwd, 'node_modules', 'typescript-eslint'));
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
    apiDependentTools: apiDependentTools(cwd, deps),
    typescriptMajor: typescriptMajor(cwd, deps),
    zoneGlobs: zoneGlobs(cwd),
    existing: existingHarness(cwd, deps),
  };
  return facts;
};
