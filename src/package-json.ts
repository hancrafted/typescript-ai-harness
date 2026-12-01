import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import type { PackageJsonPatch } from './types';

const pkgPath = (cwd: string): string => join(cwd, 'package.json');

export function ensurePackageJson(cwd: string): boolean {
  const path = pkgPath(cwd);
  if (existsSync(path)) return false;
  const pkg = { name: basename(cwd), version: '0.0.0', private: true };
  writeFileSync(path, `${JSON.stringify(pkg, null, 2)}\n`);
  return true;
}

export function mergePackageJson(cwd: string, patches: PackageJsonPatch[]): void {
  const path = pkgPath(cwd);
  const pkg = JSON.parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
  const scripts: Record<string, string> = { ...((pkg.scripts as Record<string, string>) ?? {}) };
  for (const patch of patches) Object.assign(scripts, patch.scripts ?? {});
  pkg.scripts = scripts;
  writeFileSync(path, `${JSON.stringify(pkg, null, 2)}\n`);
}
