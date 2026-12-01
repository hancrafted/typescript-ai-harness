import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { appendMissingLines } from './append-lines';
import { isInsideGitWorkTree } from './git';
import { mergeJsonText } from './json-merge';
import { ensureLabels, type LabelTracker } from './labels';
import { normalizeLineEndings } from './line-endings';
import { applyManagedBlock } from './managed-block';
import { retiredAdrFiles } from './manifest';
import { ensurePackageJson, mergePackageJson } from './package-json';
import type { Action, Exec } from './types';

export interface ApplyOpts {
  cwd: string;
  exec: Exec;
  dryRun?: boolean;
  log?: (message: string) => void;
  tracker?: LabelTracker;
}

export interface ApplyReport {
  notices: string[];
}

interface Resolved {
  cwd: string;
  exec: Exec;
  dryRun: boolean;
  log: (message: string) => void;
  tracker?: LabelTracker;
}

const ofKind = <K extends Action['kind']>(actions: Action[], kind: K): Extract<Action, { kind: K }>[] =>
  actions.filter((a): a is Extract<Action, { kind: K }> => a.kind === kind);

export async function apply(actions: Action[], opts: ApplyOpts): Promise<ApplyReport> {
  const ctx: Resolved = {
    cwd: opts.cwd,
    exec: opts.exec,
    dryRun: opts.dryRun ?? false,
    log: opts.log ?? (() => undefined),
    tracker: opts.tracker,
  };
  await ensureGitRepoStep(ctx);
  ensurePkgStep(ctx);
  mergeStep(actions, ctx);
  mergeJsonStep(actions, ctx);
  managedBlockStep(actions, ctx);
  appendStep(actions, ctx);
  await installStep(actions, ctx);
  writeStep(actions, ctx);
  retireStep(actions, ctx);
  copyAssetStep(actions, ctx);
  symlinkStep(actions, ctx);
  noticeStep(actions, ctx);
  await commandStep(actions, ctx);
  const labels = ofKind(actions, 'ensureLabels').flatMap((a) => a.labels);
  return { notices: await ensureLabels(labels, ctx) };
}

async function ensureGitRepoStep(ctx: Resolved): Promise<void> {
  if (isInsideGitWorkTree(ctx.cwd)) return;
  ctx.log('init   git repository (archgate requires one)');
  if (!ctx.dryRun) await ctx.exec('git', ['init', '--quiet'], { cwd: ctx.cwd });
}

function ensurePkgStep(ctx: Resolved): void {
  const absent = !existsSync(join(ctx.cwd, 'package.json'));
  if (!absent) return;
  ctx.log('init   package.json (minimal)');
  if (!ctx.dryRun) ensurePackageJson(ctx.cwd);
}

function mergeStep(actions: Action[], ctx: Resolved): void {
  const patches = ofKind(actions, 'mergePackageJson').map((a) => a.patch);
  if (!patches.length) return;
  const keys = patches.flatMap((p) => Object.keys(p.scripts ?? {}));
  ctx.log(`merge  package.json scripts: ${keys.join(', ')}`);
  if (!ctx.dryRun) mergePackageJson(ctx.cwd, patches);
}

function mergeJsonStep(actions: Action[], ctx: Resolved): void {
  for (const action of ofKind(actions, 'mergeJson')) {
    ctx.log(`merge  ${action.path} keys: ${Object.keys(action.patch).join(', ')}`);
    if (ctx.dryRun) continue;
    const path = join(ctx.cwd, action.path);
    const current = existsSync(path) ? readFileSync(path, 'utf8') : undefined;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, mergeJsonText(current, action.patch, action.path));
  }
}

function managedBlockStep(actions: Action[], ctx: Resolved): void {
  for (const action of ofKind(actions, 'managedBlock')) {
    ctx.log(`block  ${action.path} (harness:begin..harness:end)`);
    if (ctx.dryRun) continue;
    const path = join(ctx.cwd, action.path);
    const current = existsSync(path) ? readFileSync(path, 'utf8') : undefined;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, applyManagedBlock(current, action), { mode: fileMode(action.path) });
  }
}

const fileMode = (path: string): number => (path.startsWith('.husky/') ? 0o755 : 0o644);

function appendStep(actions: Action[], ctx: Resolved): void {
  for (const action of ofKind(actions, 'appendLines')) {
    ctx.log(`append ${action.path} += ${[...new Set(action.lines)].join(', ')}`);
    if (!ctx.dryRun) appendMissingLines(ctx.cwd, action.path, action.lines);
  }
}

async function installStep(actions: Action[], ctx: Resolved): Promise<void> {
  const dev = [...new Set(ofKind(actions, 'installDeps').flatMap((a) => a.dev))];
  if (!dev.length) return;
  ctx.log(`install npm i -D ${dev.join(' ')}`);
  if (!ctx.dryRun) await ctx.exec('npm', ['install', '--save-dev', ...dev], { cwd: ctx.cwd });
}

function writeStep(actions: Action[], ctx: Resolved): void {
  for (const action of ofKind(actions, 'writeFile')) writeOne(action, ctx);
}

function copyAssetStep(actions: Action[], ctx: Resolved): void {
  for (const action of ofKind(actions, 'copyAsset')) {
    const dest = join(ctx.cwd, action.to);
    ctx.log(`copy   ${action.to} (from bundled asset)`);
    if (ctx.dryRun) continue;
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(action.from, dest, { recursive: true, force: true });
  }
}

function retireStep(actions: Action[], ctx: Resolved): void {
  const dir = join(ctx.cwd, '.archgate', 'adrs');
  for (const action of ofKind(actions, 'retireAdrs')) {
    for (const file of existsSync(dir) ? retiredAdrFiles(readdirSync(dir), action.policy) : []) {
      ctx.log(`delete .archgate/adrs/${file} (retired harness ADR)`);
      if (ctx.dryRun) continue;
      rmSync(join(dir, file), { force: true });
      if (file.endsWith('.md')) rmSync(join(ctx.cwd, '.claude', 'rules', file.toLowerCase()), { force: true });
    }
  }
}

function symlinkStep(actions: Action[], ctx: Resolved): void {
  for (const action of ofKind(actions, 'symlink')) symlinkOne(action, ctx);
}

function noticeStep(actions: Action[], ctx: Resolved): void {
  for (const action of ofKind(actions, 'notice')) ctx.log(`notice ${action.message}`);
}

async function commandStep(actions: Action[], ctx: Resolved): Promise<void> {
  for (const action of actions) {
    if (action.kind === 'runCommand') {
      ctx.log(`run    ${action.command} ${action.args.join(' ')}`);
      if (!ctx.dryRun) await ctx.exec(action.command, action.args, { cwd: ctx.cwd });
    } else if (action.kind === 'normalizeLineEndings') {
      ctx.log(`eol    ${action.dir} (CRLF to LF)`);
      if (!ctx.dryRun) normalizeLineEndings(join(ctx.cwd, action.dir));
    }
  }
}

function writeOne(action: Extract<Action, { kind: 'writeFile' }>, ctx: Resolved): void {
  const target = join(ctx.cwd, action.path);
  if (!action.overwrite && existsSync(target)) {
    ctx.log(`skip   ${action.path} (exists, not overwritten)`);
    return;
  }
  ctx.log(`write  ${action.path}`);
  if (ctx.dryRun) return;
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, action.contents, { mode: fileMode(action.path) });
}

function symlinkOne(action: Extract<Action, { kind: 'symlink' }>, ctx: Resolved): void {
  ctx.log(`symlink ${action.path} -> ${action.target}`);
  if (ctx.dryRun) return;
  const link = join(ctx.cwd, action.path);
  try {
    mkdirSync(dirname(link), { recursive: true });
    rmSync(link, { force: true });
    symlinkSync(action.target, link);
  } catch (cause) {
    throw new Error(
      `symlink ${action.path} -> ${action.target} failed: a real symlink is required ` +
        `(a copied file would invert archgate's adr-claude-rules-symlink check); this ` +
        `platform may need elevated permissions, e.g. Windows Developer Mode (#4)`,
      { cause },
    );
  }
}
