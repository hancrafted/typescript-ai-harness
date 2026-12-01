export type PlanName = 'quick' | 'commit' | 'verify' | 'push' | 'static' | 'unit' | 'nightly' | 'build';

export const PLAN_NAMES: readonly PlanName[] = [
  'quick',
  'commit',
  'verify',
  'push',
  'static',
  'unit',
  'nightly',
  'build',
];

export type LaneId = 'always' | 'docs' | 'code' | 'slow' | 'build' | 'mutation';

export type Requirement = { script: string } | { bin: string } | { file: string };

export interface TestRun {
  suite: 'fast' | 'slow' | 'build';
}

export interface Step {
  name: string;
  command: string;
  args: string[];
  lane: LaneId;
  requires?: Requirement;
  testLock?: true;
  showOutput?: true;
  test?: TestRun;
}

export interface Plan {
  label: string;
  preflight: boolean;
  phases: Step[][];
}

export interface StepRun {
  code: number;
  output: string;
  milliseconds: number;
  report?: VitestJsonReport;
}

export interface VitestJsonReport {
  testResults: readonly {
    name: string;
    assertionResults: readonly { fullName: string; duration?: number | null }[];
  }[];
}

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
  buildGlobs: string[];
  extraSteps: ExtraStep[];
  testBudgetMilliseconds: number;
  mutation: MutationSettings;
}

export interface MutationSettings {
  minScore: number;
  timeBudgetSeconds: number;
}

export interface Changes {
  paths?: readonly string[];
  mergeBase?: string | null;
  pushedRefs?: readonly string[];
}
