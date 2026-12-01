import { HARNESS_VERSION } from '../../harness-config';
import { VERIFY_PACKAGE } from '../verify';

export const CHECKOUT = 'actions/checkout@v7';
export const SETUP_NODE = 'actions/setup-node@v7';
export const CACHE = 'actions/cache@v6';
export const GITHUB_SCRIPT = 'actions/github-script@v8';
export const HARNESS_COMMAND = 'npx typescript-ai-harness verify';
export const HARNESS_DEPENDENCY = `${VERIFY_PACKAGE}@${HARNESS_VERSION}`;

/** A YAML single-quoted scalar. */
export const yamlString = (text: string): string => `'${text.replaceAll("'", "''")}'`;

/** A string literal inside a `${{ }}` expression. */
export const exprString = (text: string): string => `'${text.replaceAll("'", "''")}'`;

export const indent = (lines: readonly string[], spaces: number): string[] =>
  lines.map((line) => (line === '' ? line : `${' '.repeat(spaces)}${line}`));

export interface SetupOptions {
  /** Full history: archgate and the boundary gate compare against the base branch. */
  fullHistory: boolean;
  archgate: boolean;
}

/**
 * The steps every job starts with: checkout, Node from `.nvmrc`, the `node_modules` cache (a hit skips
 * `npm ci`) and, with archgate, the cache of its launcher's binary download. Keys hash the lockfile, so a
 * dependency bump refreshes both caches.
 */
export function setupSteps({ fullHistory, archgate }: SetupOptions): string[] {
  const lines = [
    `- uses: ${CHECKOUT}`,
    ...(fullHistory ? ['  with:', '    fetch-depth: 0'] : []),
    `- uses: ${SETUP_NODE}`,
    '  with:',
    '    node-version-file: .nvmrc',
    '    cache: npm',
    '- name: Restore node_modules',
    '  id: modules',
    `  uses: ${CACHE}`,
    '  with:',
    '    path: node_modules',
    "    key: node-modules-${{ runner.os }}-${{ hashFiles('.nvmrc', 'package-lock.json') }}",
    '- name: Install dependencies',
    "  if: steps.modules.outputs.cache-hit != 'true'",
    '  run: npm ci',
  ];
  if (!archgate) return lines;
  return [
    ...lines,
    '- name: Restore the archgate binary',
    `  uses: ${CACHE}`,
    '  with:',
    '    path: ~/.archgate/bin',
    "    key: archgate-${{ runner.os }}-${{ hashFiles('package-lock.json') }}",
  ];
}

/** The `jobs:` entry of one job: `id:` then its fields, indented. */
export function job(id: string, body: readonly string[]): string[] {
  return [`  ${id}:`, ...indent(body, 4)];
}
