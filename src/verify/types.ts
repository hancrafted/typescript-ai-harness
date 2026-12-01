/**
 * Vocabulary of the `verify` subcommand: a Plan is ordered phases of Steps; the
 * Steps of one phase run together, a failed phase stops the Plan. A Step belongs
 * to a Lane, and the change kind of the change set decides which Lanes run.
 */

export type PlanName = 'quick' | 'commit' | 'verify' | 'push' | 'static' | 'unit' | 'nightly';

export const PLAN_NAMES: readonly PlanName[] = ['quick', 'commit', 'verify', 'push', 'static', 'unit', 'nightly'];

/**
 * `always`: runs for every change (the staged autofix).
 * `docs`: checks that govern Markdown (ADRs, agent docs); they run for every change.
 * `code`: checks that read source; a docs-only change skips them.
 * `slow`, `build`, `mutation`: the push-only lanes. `mutation` runs the advisory mutation step.
 */
export type LaneId = 'always' | 'docs' | 'code' | 'slow' | 'build' | 'mutation';

/** What the Target must have for a Step to make sense; a Step without it is skipped, not failed. */
export type Requirement = { script: string } | { bin: string } | { file: string };

/** How a vitest Step adapts to the machine: the fast suite also reports tests over the budget. */
export interface TestRun {
  suite: 'fast' | 'slow';
}

export interface Step {
  name: string;
  command: string;
  args: string[];
  lane: LaneId;
  requires?: Requirement;
  /** Holds the test lock while it runs, so concurrent agents do not run suites at the same time. */
  testLock?: true;
  /** Prints the output of a passing Step too: an advisory report is the point of the Step. */
  showOutput?: true;
  test?: TestRun;
}

export interface Plan {
  label: string;
  /** Run the preflight (checkout health) before the first phase. */
  preflight: boolean;
  phases: Step[][];
}

export interface StepRun {
  code: number;
  output: string;
  milliseconds: number;
  /** The vitest JSON report of a fast suite run, for the test budget. */
  report?: VitestJsonReport;
}

export interface VitestJsonReport {
  testResults: readonly {
    name: string;
    assertionResults: readonly { fullName: string; duration?: number | null }[];
  }[];
}

/** A Step the project adds in `extraVerifySteps` of `harness.config.json`. */
export interface ExtraStep {
  name: string;
  command: string;
  args: string[];
  plans: PlanName[];
  lane: LaneId;
}

export interface VerifyConfig {
  baseBranch: string;
  buildScript: string | null;
  /** Changed paths (globs) that make the push plan run the build script. */
  buildGlobs: string[];
  extraSteps: ExtraStep[];
  /** A fast test over this runs past the budget and is reported. */
  testBudgetMilliseconds: number;
  mutation: MutationSettings;
}

/** The mutation testing values of `harness.config.json`: the nightly gate and the pre-push cap. */
export interface MutationSettings {
  /** The nightly run fails under this mutation score (percent). */
  minScore: number;
  /** The pre-push run stops starting mutants after this many seconds and reports. */
  timeBudgetSeconds: number;
}

/** What the change set looks like; the Plan builder reads it, git is behind a port. */
export interface Changes {
  /** Changed paths for the commit and push plans; undefined for plans that do not classify. */
  paths?: readonly string[];
  /** Merge-base with the default branch; null when there is none. */
  mergeBase?: string | null;
  /** Remote refs a push targets, one `refs/heads/<name>` per entry. */
  pushedRefs?: readonly string[];
}
