import { budgetReport, overBudget } from './budget';
import type { Load } from './load';
import type { Plan, Requirement, Step, StepRun } from './types';

/** What the Target offers: scripts, installed tools and files. Behind a port; the real one reads the disk. */
export interface Capabilities {
  has(requirement: Requirement): boolean;
}

/** Runs one Step to its end. `load` is set for a test Step: the executor adds the workers and timeout. */
export type Exec = (step: Step, load: Load | undefined) => Promise<StepRun>;

/** Holds the test lock while `fn` runs, taking it once for all test Steps of a Plan. */
export type Hold = (fn: () => Promise<void>) => Promise<void>;

export interface SchedulerPorts {
  exec: Exec;
  capabilities: Capabilities;
  hold: Hold;
  /** Samples the machine load; called after the lock is taken, so waiting for the lock does not count as load. */
  sampleLoad: () => Promise<Load>;
  print: (text: string) => void;
  root: string;
  testBudgetMilliseconds: number;
}

function heldOnce(hold: Hold): { take: () => Promise<void>; release: () => Promise<void> } {
  let letGo = (): void => undefined;
  let held: Promise<void> = Promise.resolve();
  let taken: Promise<void> | null = null;
  const take = (): Promise<void> =>
    (taken ??= new Promise<void>((acquired, failed) => {
      held = hold(() => {
        acquired();
        return new Promise<void>((done) => (letGo = done));
      });
      held.catch(failed);
    }));
  const release = async (): Promise<void> => {
    letGo();
    await held.catch(() => undefined);
  };
  return { take, release };
}

/**
 * Wraps an executor so every Step with `testLock` runs while one hold of the lock is
 * kept across all of them, and the hold ends after the last locked Step. A Plan that
 * has two locked Steps therefore waits for the lock once, and no other agent's suite
 * runs between them.
 */
export function holdAcrossLockedSteps(
  plan: Plan,
  run: (step: Step) => Promise<StepRun>,
  hold: Hold,
): { run: (step: Step) => Promise<StepRun>; release: () => Promise<void> } {
  let left = plan.phases.flat().filter((step) => step.testLock).length;
  const { take, release } = heldOnce(hold);
  const locked = async (step: Step): Promise<StepRun> => {
    if (!step.testLock) return run(step);
    await take();
    try {
      return await run(step);
    } finally {
      left -= 1;
      if (left === 0) await release();
    }
  };
  return { run: locked, release };
}

const SKIPPED: StepRun = { code: 0, output: '', milliseconds: 0 };

function describeRequirement(requirement: Requirement): string {
  if ('script' in requirement) return `no "${requirement.script}" script in package.json`;
  if ('bin' in requirement) return `${requirement.bin} is not installed`;
  return `${requirement.file} does not exist`;
}

function stepReport(step: Step, run: StepRun): string {
  const took = `(${(run.milliseconds / 1000).toFixed(1)}s)`;
  if (run.code !== 0) return `✖ ${step.name} ${took}\n${run.output}`;
  return step.showOutput ? `✔ ${step.name} ${took}\n${run.output}`.trimEnd() : `✔ ${step.name} ${took}`;
}

interface Outcome {
  step: Step;
  run: StepRun;
}

function canRun(step: Step, ports: SchedulerPorts): boolean {
  return step.requires === undefined || ports.capabilities.has(step.requires);
}

async function runStep(step: Step, ports: SchedulerPorts, run: (step: Step) => Promise<StepRun>): Promise<Outcome> {
  if (step.requires !== undefined && !canRun(step, ports)) {
    ports.print(`○ ${step.name} skipped (${describeRequirement(step.requires)})`);
    return { step, run: SKIPPED };
  }
  const result = await run(step).catch((error: unknown): StepRun => ({
    code: 1,
    output: `${error instanceof Error ? error.message : String(error)}\n`,
    milliseconds: 0,
  }));
  ports.print(stepReport(step, result));
  return { step, run: result };
}

function printBudget(outcomes: readonly Outcome[], ports: SchedulerPorts): boolean {
  let exceeded = false;
  for (const { step, run } of outcomes) {
    if (step.test?.suite !== 'fast' || run.report === undefined) continue;
    const over = overBudget(run.report, ports.testBudgetMilliseconds, ports.root);
    for (const line of budgetReport(over, ports.testBudgetMilliseconds)) ports.print(line);
    exceeded ||= over.length > 0;
  }
  return exceeded;
}

/**
 * Runs the phases in order; the Steps of a phase run together. A failed Step ends its
 * phase and fails the Plan. Returns true when the Plan passed. A Step the Target cannot
 * run (a missing script or tool) is skipped and named, never failed.
 */
export async function runPlan(plan: Plan, ports: SchedulerPorts): Promise<boolean> {
  const withLoad = async (step: Step): Promise<StepRun> =>
    ports.exec(step, step.test === undefined ? undefined : await ports.sampleLoad());
  const runnable: Plan = {
    ...plan,
    phases: plan.phases.map((phase) => phase.filter((step) => canRun(step, ports))),
  };
  const { run, release } = holdAcrossLockedSteps(runnable, withLoad, ports.hold);
  try {
    return await runPhases(plan, ports, run);
  } finally {
    await release();
  }
}

async function runPhases(plan: Plan, ports: SchedulerPorts, run: (step: Step) => Promise<StepRun>): Promise<boolean> {
  const all: Outcome[] = [];
  for (const phase of plan.phases) {
    const outcomes = await Promise.all(phase.map((step) => runStep(step, ports, run)));
    all.push(...outcomes);
    const failed = outcomes.filter(({ run: result }) => result.code !== 0).map(({ step }) => step.name);
    if (failed.length > 0) {
      printBudget(all, ports);
      ports.print(`✖ ${plan.label}: FAIL in ${failed.join(', ')}`);
      return false;
    }
  }
  if (printBudget(all, ports)) {
    ports.print(`✖ ${plan.label}: FAIL in the test budget`);
    return false;
  }
  ports.print(`✔ ${plan.label}: PASS`);
  return true;
}
