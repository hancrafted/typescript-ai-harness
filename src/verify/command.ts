import { readFileSync } from 'node:fs';
import path from 'node:path';
import { readCheckoutFacts } from './checkout-facts';
import { parseVerifyConfig } from './config';
import { diskCapabilities, processExec, sampleLoad } from './exec-step';
import { currentBranch, detectBaseBranch, gitCommonDir, readChanges } from './git-facts';
import { planFor } from './plans';
import { findViolations, violationLines } from './preflight';
import { runPlan, type Hold } from './scheduler';
import { testLockPath, withTestLock } from './test-lock';
import { PLAN_NAMES, type Plan, type PlanName, type VerifyConfig } from './types';

export interface VerifyIo {
  cwd: string;
  env: NodeJS.ProcessEnv;
  print: (text: string) => void;
  printError: (text: string) => void;
  /** Reads what git pipes to a pre-push hook; empty when stdin is a terminal. */
  readPushRefs: () => Promise<string>;
}

const USAGE = `usage: typescript-ai-harness verify <${PLAN_NAMES.join('|')}> [--dry-run]`;

function readConfig(cwd: string): VerifyConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path.join(cwd, 'harness.config.json'), 'utf8'));
  } catch {
    raw = {};
  }
  return parseVerifyConfig(raw, detectBaseBranch(cwd));
}

function describePlan(plan: Plan, notes: readonly string[]): string[] {
  const phases = plan.phases.map(
    (phase, index) => `  phase ${index + 1}: ${phase.map((step) => step.name).join(', ')}`,
  );
  return [...notes, `${plan.label}${plan.preflight ? ' (with preflight)' : ''}`, ...phases];
}

function lockHold(io: VerifyIo): Hold {
  // A CI runner is not shared with other agents, so it needs no lock.
  if (io.env.CI) return (fn) => fn();
  const lock = testLockPath(io.cwd, gitCommonDir(io.cwd));
  const branch = currentBranch(io.cwd);
  return (fn) => withTestLock({ lock, branch, log: (line) => io.printError(line) }, fn);
}

function preflightPasses(io: VerifyIo): boolean {
  const violations = findViolations(readCheckoutFacts(io.cwd));
  for (const line of violationLines(violations)) io.printError(line);
  if (violations.length === 0) io.print('✔ preflight: node_modules, hooks and links are healthy');
  return violations.length === 0;
}

async function plan(name: PlanName, config: VerifyConfig, io: VerifyIo): Promise<ReturnType<typeof planFor>> {
  const pushStdin = name === 'push' ? await io.readPushRefs() : '';
  return planFor(name, config, readChanges({ name, cwd: io.cwd, baseBranch: config.baseBranch, pushStdin }));
}

/**
 * `typescript-ai-harness verify <plan>`: composes the real ports (git, processes, lock,
 * CPU sampling) around the pure plans and the scheduler. Returns the exit code.
 */
export async function verifyCommand(args: readonly string[], io: VerifyIo): Promise<number> {
  const name = PLAN_NAMES.find((candidate) => candidate === args[0]);
  if (name === undefined) {
    io.printError(USAGE);
    return 2;
  }
  try {
    return await execute(name, args.includes('--dry-run'), io);
  } catch (error) {
    io.printError(`✖ verify ${name}: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

async function execute(name: PlanName, dryRun: boolean, io: VerifyIo): Promise<number> {
  const config = readConfig(io.cwd);
  const { plan: chosen, notes } = await plan(name, config, io);
  if (dryRun) {
    for (const line of describePlan(chosen, notes)) io.print(line);
    return 0;
  }
  for (const note of notes) io.print(note);
  if (chosen.preflight && !preflightPasses(io)) return 1;
  const passed = await runPlan(chosen, {
    exec: processExec(io.cwd, () => Date.now()),
    capabilities: diskCapabilities(io.cwd),
    hold: lockHold(io),
    sampleLoad: () => sampleLoad(io.env),
    print: io.print,
    root: io.cwd,
    testBudgetMilliseconds: config.testBudgetMilliseconds,
  });
  return passed ? 0 : 1;
}

/** What a pre-push hook gets on stdin; a terminal (a manual `verify push`) has none. */
export async function readPushRefsFromStdin(): Promise<string> {
  if (process.stdin.isTTY) return '';
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8');
}
