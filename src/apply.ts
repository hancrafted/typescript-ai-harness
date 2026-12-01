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
  /** The issue-tracker port for `ensureLabels`. Absent means unreachable: the commands are reported, never run. */
  tracker?: LabelTracker;
}

/** What the developer must still do by hand after apply, for the end-of-run summary. */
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

/** Narrow an Action[] to a single kind, preserving emission order. */
const ofKind = <K extends Action['kind']>(actions: Action[], kind: K): Extract<Action, { kind: K }>[] =>
  actions.filter((a): a is Extract<Action, { kind: K }> => a.kind === kind);

/**
 * The single executor for every declarative Action (ADR-0004). Steps run in a
 * fixed canonical order regardless of emission order: ensure a git repo → ensure
 * package.json → merge package.json → merge JSON → managed blocks (`.npmrc`
 * lands before any install) → gitignore → install → write configs → retire
 * dropped harness ADRs → copy asset bundles → symlink into them → run commands. The git repo comes first
 * because the whole workspace must sit inside a work tree for archgate to see the
 * symlinks (`ensureGitRepoStep`); install precedes the run-commands because their
 * binaries (husky — the only shell-out left after ADR-0005 v4 retired `archgate
 * init`) must exist first; symlinks are created after the copy so their targets
 * already exist in the copied tree, and both precede the commands so a hook that
 * runs `archgate check` sees the materialised workspace. Tracker labels come
 * last: they change the remote tracker, not the Target, and a failure there
 * becomes a reported follow-up instead of an error.
 * `dryRun` reports every intended change and touches nothing (ADR-0002).
 */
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

/**
 * Initialise a git repository when the Target is not already inside one (US:
 * foreign-target first-run). archgate's file walk only surfaces the
 * `.claude/rules/*.md` symlinks under a git work tree, so a fresh, un-inited
 * Target would false-fail `adr-claude-rules-symlink` on the very symlinks this
 * apply just created. Checked against an *enclosing* work tree, so a Target that
 * is a subdirectory of an existing repo is never nested. `git init` is benign
 * and idempotent; a re-run in an already-inited Target skips it.
 */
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

/**
 * Copy a bundled-asset (sub)tree into the Target (ADR-0010 §5). `from` is an
 * absolute path into the CLI's captured bundle (always under
 * `assets/core-bundle/`, #48); `to` is Target-relative (always under
 * `.archgate/`). The bundle is Tool-owned, so existing files are overwritten
 * (`force`) on every run.
 *
 * The copy is **unconditional** — there is no self-apply special case. Because
 * the source is always the committed asset and the destination always the
 * Target's `.archgate/`, the two never coincide, so the same `cpSync(force)` runs
 * for self-apply and a foreign Target alike (ADR-0010 §1/§4 v2). This is what
 * makes the self-apply dogfood the actual overwrite test rather than a skipped
 * no-op: the CI freshness guard keeps the asset byte-equal to canonical, so on a
 * committed state the overwrite yields a clean `git diff`.
 */
function copyAssetStep(actions: Action[], ctx: Resolved): void {
  for (const action of ofKind(actions, 'copyAsset')) {
    const dest = join(ctx.cwd, action.to);
    ctx.log(`copy   ${action.to} (from bundled asset)`);
    if (ctx.dryRun) continue;
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(action.from, dest, { recursive: true, force: true });
  }
}

/** Delete dropped harness ADRs (and each `.md`'s `.claude/rules/` link) before the copy, so a rename leaves no twin id. */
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

/**
 * Create a REAL relative symlink, replacing whatever is already at the path so a
 * re-run is idempotent (Tool-owned). It never falls back to copying the target's
 * body: a copy would let `archgate check` open the file and invert its
 * `adr-claude-rules-symlink` rule, turning every ADR into a false violation
 * (ADR-0010 §5). A creation failure — e.g. Windows without Developer Mode
 * (deferred, #4) — is wrapped and rethrown so it surfaces loudly instead of
 * degrading silently.
 */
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
