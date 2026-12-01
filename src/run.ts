import { apply, type ApplyOpts } from './apply';
import { detect } from './detect';
import { assertCanApply, type Detector, type Facts } from './facts';
import { buildPlan } from './plan';
import type { Action, Answers } from './types';

/** Run-level options: the apply seam plus the `--yes` flag, which the plan (not apply) consumes. */
export interface RunOpts extends ApplyOpts {
  /** `--yes`: headless. Flows into the plan so Integrations can pick a headless-safe path (ADR-0005). */
  yes?: boolean;
  /** The detect port. Defaults to the real filesystem and git reader. */
  detect?: Detector;
}

/** Read the Target's facts and refuse (throw) before any write when it is unsupported or brownfield. */
export async function detectOrStop(cwd: string, detector: Detector = detect): Promise<Facts> {
  const facts = await detector(cwd);
  assertCanApply(facts);
  return facts;
}

/**
 * The single primary seam (Testing Decisions): build the declarative plan for a
 * resolved set of answers and apply it against `cwd` using the injected `exec`.
 * Tests drive this directly; the interactive layer sits above it.
 */
export async function run(answers: Answers, opts: RunOpts): Promise<{ actions: Action[]; notices: string[] }> {
  const facts = await detectOrStop(opts.cwd, opts.detect);
  const actions = buildPlan(answers, { cwd: opts.cwd, facts, yes: opts.yes ?? false });
  const { notices } = await apply(actions, opts);
  return { actions, notices };
}
