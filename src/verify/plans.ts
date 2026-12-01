import { changeKind, touches } from './change-kind';
import type { Changes, LaneId, Plan, PlanName, Step, VerifyConfig } from './types';

const npmScript = (name: string, scriptName: string, lane: LaneId): Step => ({
  name,
  command: 'npm',
  args: ['run', '-s', scriptName],
  lane,
  requires: { script: scriptName },
});

interface Tool {
  name: string;
  bin: string;
  args: string[];
  lane: LaneId;
}

const tool = ({ name, bin, args, lane }: Tool): Step => ({
  name,
  command: bin,
  args,
  lane,
  requires: { bin },
});

const ARCHGATE = tool({ name: 'archgate', bin: 'archgate', args: ['check'], lane: 'docs' });
const DOCS = npmScript('docs', 'check:docs', 'docs');
const FORMAT = npmScript('format', 'format:check', 'docs');
const LINT = npmScript('lint', 'lint', 'code');
const LINT_FAST = tool({ name: 'lint', bin: 'oxlint', args: ['.'], lane: 'code' });
const TYPECHECK = tool({ name: 'typecheck', bin: 'tsc', args: ['--noEmit'], lane: 'code' });
const KNIP = npmScript('knip', 'knip', 'code');
const BOUNDARIES = npmScript('boundaries', 'boundaries', 'code');
const LINT_STAGED = tool({ name: 'lint-staged', bin: 'lint-staged', args: [], lane: 'always' });

const vitest = (suite: 'fast' | 'slow', args: string[]): Step => ({
  name: suite === 'fast' ? 'test' : 'slow',
  command: 'vitest',
  args: ['run', ...args],
  lane: suite === 'fast' ? 'code' : 'slow',
  requires: suite === 'fast' ? { bin: 'vitest' } : { file: 'vitest.slow.config.ts' },
  testLock: true,
  test: { suite },
});

const SLOW_CONFIG = ['--config', 'vitest.slow.config.ts'];

/**
 * The mutation lane: the advisory `test:mutation` run on the changed code. It skips itself when the Target has
 * no such script. It takes no test lock, because it holds its own mutation lock, and it shows its report
 * (and the cap it reached) on a pass too, because the report is its only output.
 */
const MUTATION: Step = { ...npmScript('mutation', 'test:mutation', 'mutation'), showOutput: true };

const VERIFY_PHASES = (): Step[][] => [
  [ARCHGATE, DOCS, FORMAT],
  [LINT, TYPECHECK, vitest('fast', []), KNIP, BOUNDARIES],
];

/** The checks that read no test: what the CI `static` job runs. */
const STATIC_PHASES = (): Step[][] => VERIFY_PHASES().map((phase) => phase.filter((step) => step.test === undefined));

/**
 * The nightly proofs, run together: the whole slow lane (not only the changes since the merge-base)
 * and the fast suite for its time budget. A Target with no slow test still passes.
 */
const NIGHTLY_PHASES = (): Step[][] => [[vitest('slow', [...SLOW_CONFIG, '--passWithNoTests']), vitest('fast', [])]];

function pushToBase(config: VerifyConfig, pushedRefs: readonly string[]): boolean {
  return pushedRefs.includes(`refs/heads/${config.baseBranch}`);
}

function slowStep(mergeBase: string | null | undefined): Step {
  if (mergeBase === null || mergeBase === undefined) return vitest('slow', SLOW_CONFIG);
  return vitest('slow', [...SLOW_CONFIG, '--changed', mergeBase, '--passWithNoTests']);
}

interface BuildDecision {
  build: boolean;
  note: string;
}

function decideBuild(config: VerifyConfig, changes: Changes): BuildDecision {
  const { mergeBase = null, paths = [], pushedRefs = [] } = changes;
  const { baseBranch, buildScript, buildGlobs } = config;
  if (buildScript === null) return { build: false, note: 'no build script is configured: skipping the build' };
  const reason = [
    [pushToBase(config, pushedRefs), `push to ${baseBranch}`],
    [mergeBase === null, `no merge-base with ${baseBranch}`],
    [touches(paths, buildGlobs), `a build input changed since ${mergeBase}`],
  ].find(([applies]) => applies);
  if (reason !== undefined) return { build: true, note: `${reason[1] as string}: building` };
  return { build: false, note: `no build input changed since ${mergeBase}: skipping the build` };
}

function buildStep(scriptName: string): Step {
  return npmScript('build', scriptName, 'build');
}

function pushPhases(config: VerifyConfig, changes: Changes): { phases: Step[][]; notes: string[] } {
  const decision = decideBuild(config, changes);
  const phases = [...VERIFY_PHASES(), [slowStep(changes.mergeBase)], [MUTATION]];
  if (decision.build && config.buildScript !== null) phases.push([buildStep(config.buildScript)]);
  const noBase =
    changes.mergeBase === null ? ['no merge-base with the default branch: running the whole slow lane'] : [];
  return { phases, notes: [...noBase, decision.note] };
}

type CiPlanName = 'static' | 'unit' | 'nightly';

const isCiPlan = (name: PlanName): name is CiPlanName => name === 'static' || name === 'unit' || name === 'nightly';

/** The plans the CI workflows call by name. A CI checkout is fresh, so none runs the preflight. */
function ciPlan(name: CiPlanName): Plan {
  const phases = { static: STATIC_PHASES, unit: () => [[vitest('fast', [])]], nightly: NIGHTLY_PHASES }[name];
  return { label: `verify:${name}`, preflight: false, phases: phases() };
}

function basePlan(name: PlanName, config: VerifyConfig, changes: Changes): { plan: Plan; notes: string[] } {
  if (isCiPlan(name)) return { plan: ciPlan(name), notes: [] };
  switch (name) {
    case 'quick':
      return {
        plan: {
          label: 'verify:quick',
          preflight: false,
          phases: [[LINT_FAST, FORMAT, TYPECHECK, vitest('fast', ['--changed'])]],
        },
        notes: [],
      };
    case 'commit':
      return {
        plan: {
          label: 'verify:commit',
          preflight: true,
          phases: [[LINT_STAGED], [ARCHGATE, DOCS, TYPECHECK, vitest('fast', ['--changed'])]],
        },
        notes: [],
      };
    case 'verify':
      return { plan: { label: 'verify', preflight: true, phases: VERIFY_PHASES() }, notes: [] };
    case 'push': {
      const { phases, notes } = pushPhases(config, changes);
      return { plan: { label: 'verify:push', preflight: true, phases }, notes };
    }
  }
}

/** Lanes a change set runs: a docs-only change in the commit and push plans runs the docs lane only. */
function activeLanes(name: PlanName, paths: readonly string[] | undefined): ReadonlySet<LaneId> | 'all' {
  const classifies = (name === 'commit' || name === 'push') && paths !== undefined;
  return classifies && changeKind(paths).docsOnly ? new Set<LaneId>(['always', 'docs']) : 'all';
}

function withExtraSteps(plan: Plan, name: PlanName, config: VerifyConfig): Plan {
  const extra: Step[] = config.extraSteps
    .filter((step) => step.plans.includes(name))
    .map(({ name: stepName, command, args, lane }) => ({ name: stepName, command, args, lane }));
  if (extra.length === 0) return plan;
  const phases = plan.phases.map((phase) => [...phase]);
  const target = Math.max(phases.length - 1, 0);
  phases[target] = [...(phases[target] ?? []), ...extra];
  return { ...plan, phases };
}

export interface PlanResult {
  plan: Plan;
  notes: string[];
}

/**
 * The Plan for a plan name, the project's config and the change set. Pure data:
 * nothing here spawns a process, reads git or touches the disk.
 */
export function planFor(name: PlanName, config: VerifyConfig, changes: Changes = {}): PlanResult {
  const { plan: base, notes } = basePlan(name, config, changes);
  const lanes = activeLanes(name, changes.paths);
  const plan = withExtraSteps(base, name, config);
  if (lanes === 'all') return { plan, notes };
  const phases = plan.phases
    .map((phase) => phase.filter((step) => lanes.has(step.lane)))
    .filter((phase) => phase.length > 0);
  return { plan: { ...plan, phases }, notes: [...notes, 'docs-only change: running the docs lane only'] };
}
