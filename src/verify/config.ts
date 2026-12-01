import {
  PLAN_NAMES,
  type ExtraStep,
  type LaneId,
  type MutationSettings,
  type PlanName,
  type VerifyConfig,
} from './types';

const DEFAULT_TEST_BUDGET_MILLISECONDS = 3_000;
const DEFAULT_MUTATION_MIN_SCORE = 60;
const DEFAULT_MUTATION_TIME_BUDGET_SECONDS = 300;

const EXTRA_LANES: readonly LaneId[] = ['docs', 'code'];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

function fail(where: string, message: string): never {
  throw new Error(`harness.config.json: ${where} ${message}`);
}

function listOf<T extends string>(value: unknown, allowed: readonly T[] | null, where: string): T[] {
  const valid = isStringList(value) && (allowed === null || value.every((item) => allowed.includes(item as T)));
  if (!valid) fail(where, allowed === null ? 'must be a list of strings' : `must name only ${allowed.join(', ')}`);
  return value as T[];
}

function laneOf(value: unknown, where: string): LaneId {
  if (!EXTRA_LANES.includes(value as LaneId)) fail(where, `must be one of ${EXTRA_LANES.join(', ')}`);
  return value as LaneId;
}

function extraStep(value: unknown, index: number): ExtraStep {
  const where = `extraVerifySteps[${index}]`;
  if (!isRecord(value) || typeof value.name !== 'string' || typeof value.command !== 'string')
    fail(where, 'needs a string "name" and "command"');
  return {
    name: value.name,
    command: value.command,
    args: listOf(value.args ?? [], null, `${where}.args`),
    plans: listOf<PlanName>(value.plans ?? ['verify', 'push'], PLAN_NAMES, `${where}.plans`),
    lane: laneOf(value.lane ?? 'code', `${where}.lane`),
  };
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && value !== '' ? value : fallback;
}

const positive = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;

function mutationSettings(config: Record<string, unknown>): MutationSettings {
  const minScore = positive(config.mutationMinScore, DEFAULT_MUTATION_MIN_SCORE);
  if (minScore > 100) fail('mutationMinScore', 'must be a percentage up to 100');
  return {
    minScore,
    timeBudgetSeconds: positive(config.mutationTimeBudgetSeconds, DEFAULT_MUTATION_TIME_BUDGET_SECONDS),
  };
}

/**
 * The `verify` settings of the Target's `harness.config.json`. A missing key takes its
 * default (`baseBranch` the one detected from git); a malformed `extraVerifySteps` entry throws, because a silently dropped
 * check would make a green run prove less than the project asked for.
 */
export function parseVerifyConfig(raw: unknown, detectedBaseBranch: string): VerifyConfig {
  const config = isRecord(raw) ? raw : {};
  const extra = config.extraVerifySteps ?? [];
  if (!Array.isArray(extra)) throw new Error('harness.config.json: extraVerifySteps must be a list');
  return {
    baseBranch: stringOr(config.baseBranch, detectedBaseBranch),
    buildScript: typeof config.buildScript === 'string' ? config.buildScript : null,
    buildGlobs: isStringList(config.buildGlobs) ? config.buildGlobs : [],
    extraSteps: extra.map(extraStep),
    testBudgetMilliseconds:
      typeof config.testBudgetMilliseconds === 'number'
        ? config.testBudgetMilliseconds
        : DEFAULT_TEST_BUDGET_MILLISECONDS,
    mutation: mutationSettings(config),
  };
}
