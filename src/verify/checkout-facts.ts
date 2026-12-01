import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, type Stats } from 'node:fs';
import path from 'node:path';

import { gitEnv } from './git-env';
import type { CheckoutFacts } from './preflight';

function gitConfig(cwd: string, key: string): string {
  const env = gitEnv();
  const run = spawnSync('git', ['config', '--get', key], { cwd, env, encoding: 'utf8' });
  return run.status === 0 ? run.stdout.trim() : '';
}

function lstatOrNull(target: string): Stats | undefined {
  return lstatSync(target, { throwIfNoEntry: false });
}

function nodeModulesKind(root: string): CheckoutFacts['nodeModules'] {
  const stats = lstatOrNull(path.join(root, 'node_modules'));
  if (stats === undefined) return 'missing';
  return stats.isSymbolicLink() ? 'symlink' : 'directory';
}

function declaresHusky(root: string): boolean {
  if (existsSync(path.join(root, '.husky'))) return true;
  try {
    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
      devDependencies?: Record<string, string>;
    };
    return pkg.devDependencies?.husky !== undefined;
  } catch {
    return false;
  }
}

function huskyMissing(root: string): boolean {
  if (!declaresHusky(root)) return false;
  const hooksPath = gitConfig(root, 'core.hooksPath');
  return hooksPath === '' || !existsSync(path.resolve(root, hooksPath));
}

function claudeRulesNotLinks(root: string): string[] {
  const folder = path.join(root, '.claude', 'rules');
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((entry) => lstatOrNull(path.join(folder, entry))?.isSymbolicLink() !== true)
    .sort();
}

/** Reads the checkout health the preflight judges. Writes nothing. */
export function readCheckoutFacts(root: string): CheckoutFacts {
  return {
    nodeModules: nodeModulesKind(root),
    huskyMissing: huskyMissing(root),
    coreBare: gitConfig(root, 'core.bare') === 'true',
    coreSymlinksDisabled: gitConfig(root, 'core.symlinks') === 'false',
    claudeRulesNotLinks: claudeRulesNotLinks(root),
  };
}
