import { apply, type ApplyOpts } from './apply';
import { detect } from './detect';
import { assertCanApply, type Detector, type Facts } from './facts';
import { buildPlan } from './plan';
import type { Action, Answers } from './types';

export interface RunOpts extends ApplyOpts {
  yes?: boolean;
  detect?: Detector;
}

export async function detectOrStop(cwd: string, detector: Detector = detect): Promise<Facts> {
  const facts = await detector(cwd);
  assertCanApply(facts);
  return facts;
}

export async function run(answers: Answers, opts: RunOpts): Promise<{ actions: Action[]; notices: string[] }> {
  const facts = await detectOrStop(opts.cwd, opts.detect);
  const actions = buildPlan(answers, { cwd: opts.cwd, facts, yes: opts.yes ?? false });
  const { notices } = await apply(actions, opts);
  return { actions, notices };
}
