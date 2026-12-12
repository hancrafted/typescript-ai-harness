import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import type { Detector, Facts } from './facts';
import { ciWorkflow } from './integrations/github-ci/ci';
import { run } from './run';
import type { Answers, Exec, IntegrationId } from './types';

const facts = (defaultBranch: string): Facts => ({
  defaultBranch,
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  existing: [],
});

const detectBranch =
  (branch: string): Detector =>
  async () =>
    facts(branch);

const exec: Exec = async () => undefined;

const FULL: IntegrationId[] = ['archgate', 'vitest', 'verify', 'mutation', 'github-ci'];

interface Step {
  name?: string;
  uses?: string;
  run?: string;
  shell?: string;
  if?: string;
  with?: Record<string, unknown>;
}

interface Job {
  needs?: string | string[];
  if?: string;
  steps: Step[];
  permissions?: Record<string, string>;
}

interface Workflow {
  on: { push?: { branches: string[] }; schedule?: unknown[]; pull_request?: unknown };
  concurrency: { group: string; 'cancel-in-progress': string | boolean };
  jobs: Record<string, Job>;
}

const stepsOf = (workflow: Workflow): Step[] => Object.values(workflow.jobs).flatMap((job) => job.steps);

const usesCache = (job: Job, path: string): boolean =>
  job.steps.some((step) => step.uses?.startsWith('actions/cache@') && step.with?.path === path);

const runs = (job: Job | undefined, text: string): boolean =>
  (job?.steps ?? []).some((step) => step.run?.includes(text));

function ciProblems(workflow: Workflow): string[] {
  const { jobs } = workflow;
  const checks: [string, boolean][] = [
    ['the four jobs static, unit, build, gate', ['static', 'unit', 'build', 'gate'].every((id) => id in jobs)],
    ['static runs the static plan', runs(jobs.static, 'verify static')],
    ['unit runs the unit plan', runs(jobs.unit, 'verify unit')],
    ['build runs only when a build script exists', String(jobs.build?.if).includes('outputs.build')],
    ['build leaves the build script to the build plan', !runs(jobs.build, 'npm run build')],
    [
      'every check job has the full history for the merge-base',
      ['static', 'unit', 'build'].every((id) => jobs[id]?.steps[0]?.with?.['fetch-depth'] === 0),
    ],
    ['build runs the build-lane tests', runs(jobs.build, 'verify build')],
    ['gate needs static, unit and build', ['static', 'unit', 'build'].every((id) => jobs.gate?.needs?.includes(id))],
    ['gate runs even after a failed job', jobs.gate?.if === 'always()'],
    ['push and pull request triggers', Boolean(workflow.on.push && 'pull_request' in workflow.on)],
    [
      'cancel-in-progress is decided per branch',
      String(workflow.concurrency['cancel-in-progress']).includes('github.ref'),
    ],
    [
      'node_modules is cached',
      ['static', 'unit', 'build'].every((id) => jobs[id] && usesCache(jobs[id], 'node_modules')),
    ],
    [
      'the archgate binary is cached',
      ['static', 'unit', 'build'].every((id) => jobs[id] && usesCache(jobs[id], '~/.archgate/bin')),
    ],
  ];
  return checks.filter(([, ok]) => !ok).map(([name]) => name);
}

function mutationProblems(workflow: Workflow): string[] {
  const { jobs } = workflow;
  const mutation = jobs.mutation;
  const checks: [string, boolean][] = [
    ['the mutation gate runs over the whole codebase', runs(mutation, 'typescript-ai-harness mutation --gate')],
    ['the mutation job has the full history', mutation?.steps[0]?.with?.['fetch-depth'] === 0],
    ['the mutation cache is restored', mutation !== undefined && usesCache(mutation, '.fallow')],
  ];
  return checks.filter(([, ok]) => !ok).map(([name]) => name);
}

function nightlyProblems(workflow: Workflow): string[] {
  const { jobs } = workflow;
  const report = jobs.report;
  const checks: [string, boolean][] = [
    ['the slow lane and budget run through the nightly plan', runs(jobs.slow, 'verify nightly')],
    ['a schedule trigger', Array.isArray(workflow.on.schedule)],
    [
      'report waits for every other job',
      Object.keys(jobs)
        .filter((id) => id !== 'report')
        .every((id) => report?.needs?.includes(id)),
    ],
    ['report runs after a failure', String(report?.if).includes('failure')],
    ['report may write issues', report?.permissions?.issues === 'write'],
    [
      'report files an issue',
      (report?.steps ?? []).some((step) => String(step.with?.script).includes('issues.create')),
    ],
  ];
  return checks.filter(([, ok]) => !ok).map(([name]) => name);
}

const POSIX_SYNTAX = /&&|\|\||[|;<>`]|\$\(|\$[A-Za-z_{]|\bexport\b|\bfi\b|\bthen\b|\[ /;

function shellProblems(workflow: Workflow): string[] {
  return stepsOf(workflow)
    .filter((step) => step.run !== undefined && step.shell === undefined)
    .filter((step) => step.run!.includes('\n') || POSIX_SYNTAX.test(step.run!))
    .map((step) => `${step.name ?? step.run}: ${step.run}`);
}

let cwd: string;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-github-ci-'));
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

async function generate(integrations: IntegrationId[], branch = 'main'): Promise<Record<'ci' | 'nightly', Workflow>> {
  const answers: Answers = { integrations };
  await run(answers, { cwd, exec, yes: true, detect: detectBranch(branch) });
  const read = (name: string): Workflow =>
    parse(readFileSync(join(cwd, `.github/workflows/${name}.yml`), 'utf8')) as Workflow;
  return { ci: read('ci'), nightly: read('nightly') };
}

describe('success cases', () => {
  describe('github-ci', () => {
    it('writes ci.yml with the four jobs, the plans and the caches', async () => {
      // ARRANGE
      const integrations = FULL;
      // ACT
      const { ci } = await generate(integrations);
      // ASSERT
      expect(ciProblems(ci)).toEqual([]);
      expect(Object.keys(ci.jobs)).toEqual(['static', 'unit', 'build', 'gate']);
    });

    it('writes nightly.yml with the slow lane, the budget and an issue on failure', async () => {
      // ARRANGE
      const integrations = FULL;
      // ACT
      const { nightly } = await generate(integrations);
      // ASSERT
      expect(nightlyProblems(nightly)).toEqual([]);
    });

    it('adds the mutation gate to the nightly run, and the issue report waits for it', async () => {
      // ARRANGE
      const integrations = FULL;
      // ACT
      const { nightly } = await generate(integrations);
      // ASSERT
      expect(mutationProblems(nightly)).toEqual([]);
      expect(nightly.jobs.report?.needs).toContain('mutation');
    });

    it('cancels older runs of a branch but never a run of the detected default branch', async () => {
      // ARRANGE
      const branch = 'trunk';
      // ACT
      const { ci } = await generate(FULL, branch);
      // ASSERT
      expect(ci.on.push?.branches).toEqual([branch]);
      expect(ci.concurrency['cancel-in-progress']).toBe("${{ github.ref != 'refs/heads/trunk' }}");
    });

    it('keeps every step free of POSIX shell code', async () => {
      // ARRANGE
      const integrations = FULL;
      // ACT
      const { ci, nightly } = await generate(integrations);
      // ASSERT
      expect([...shellProblems(ci), ...shellProblems(nightly)]).toEqual([]);
    });

    it('decides the build job from the build script at run time, with Node and no shell', async () => {
      // ARRANGE
      // ACT
      const { ci } = await generate(FULL);
      // ASSERT
      const detect = ci.jobs.static?.steps.find((step) => step.run?.includes('scripts'));
      expect(detect?.shell).toBe('node {0}');
      expect(detect?.run).toContain("hasOwn(scripts, 'build')");
      expect(ci.jobs.build?.if).toBe("needs.static.outputs.build == 'true'");
    });
  });
});

describe('failure cases', () => {
  describe('github-ci', () => {
    it.each([
      ['the build job', (ci: Workflow) => delete ci.jobs.build, 'the four jobs static, unit, build, gate'],
      ['the gate job', (ci: Workflow) => delete ci.jobs.gate, 'the four jobs static, unit, build, gate'],
      [
        'the build tests',
        (ci: Workflow) => (ci.jobs.build.steps = ci.jobs.build.steps.filter((s) => !s.run?.includes('verify build'))),
        'build runs the build-lane tests',
      ],
      [
        'the unit plan',
        (ci: Workflow) => (ci.jobs.unit.steps = ci.jobs.unit.steps.filter((s) => !s.run?.includes('verify unit'))),
        'unit runs the unit plan',
      ],
      [
        'the static plan',
        (ci: Workflow) =>
          (ci.jobs.static.steps = ci.jobs.static.steps.filter((s) => !s.run?.includes('verify static'))),
        'static runs the static plan',
      ],
      [
        'the full history of unit',
        (ci: Workflow) => delete ci.jobs.unit.steps[0]?.with,
        'every check job has the full history for the merge-base',
      ],
      ['the build condition', (ci: Workflow) => delete ci.jobs.build.if, 'build runs only when a build script exists'],
      [
        'the node_modules cache',
        (ci: Workflow) => (ci.jobs.unit.steps = ci.jobs.unit.steps.filter((s) => s.with?.path !== 'node_modules')),
        'node_modules is cached',
      ],
      [
        'the archgate cache',
        (ci: Workflow) =>
          (ci.jobs.static.steps = ci.jobs.static.steps.filter((s) => s.with?.path !== '~/.archgate/bin')),
        'the archgate binary is cached',
      ],
      ['the gate always()', (ci: Workflow) => delete ci.jobs.gate.if, 'gate runs even after a failed job'],
      [
        'the cancel rule',
        (ci: Workflow) => (ci.concurrency['cancel-in-progress'] = true),
        'cancel-in-progress is decided per branch',
      ],
    ])('reports a ci.yml edit that drops %s', async (_what, edit, problem) => {
      // ARRANGE
      const { ci } = await generate(FULL);
      edit(ci);
      // ACT
      const problems = ciProblems(ci);
      // ASSERT
      expect(problems).toContain(problem);
    });

    it('reports a nightly.yml edit that drops the mutation gate flag', async () => {
      // ARRANGE
      const { nightly } = await generate(FULL);
      nightly.jobs.mutation.steps = nightly.jobs.mutation.steps.filter((s) => !s.run?.includes('--gate'));
      // ACT
      const problems = mutationProblems(nightly);
      // ASSERT
      expect(problems).toContain('the mutation gate runs over the whole codebase');
    });

    it('reports a nightly.yml edit that drops the issue filing', async () => {
      // ARRANGE
      const { nightly } = await generate(FULL);
      delete nightly.jobs.report;
      // ACT
      const problems = nightlyProblems(nightly);
      // ASSERT
      expect(problems).toContain('report files an issue');
    });

    it('reports a step written as POSIX shell', async () => {
      // ARRANGE
      const { ci } = await generate(FULL);
      ci.jobs.unit.steps.push({ name: 'sh', run: 'test -f a && echo "$HOME"' });
      // ACT
      const problems = shellProblems(ci);
      // ASSERT
      expect(problems).toHaveLength(1);
    });
  });
});

describe('edge cases', () => {
  describe('github-ci', () => {
    it('has no mutation job when mutation is not selected', async () => {
      // ARRANGE
      const integrations = FULL.filter((id) => id !== 'mutation');
      // ACT
      const { nightly } = await generate(integrations);
      // ASSERT
      expect(nightly.jobs.mutation).toBeUndefined();
    });

    it('quotes a default branch name that holds a quote', () => {
      // ARRANGE
      const selected: IntegrationId[] = FULL;
      // ACT
      const ci = parse(ciWorkflow({ facts: facts("it's"), selected })) as Workflow;
      // ASSERT
      expect(ci.on.push?.branches).toEqual(["it's"]);
      expect(ci.concurrency['cancel-in-progress']).toBe("${{ github.ref != 'refs/heads/it''s' }}");
    });

    it('installs the harness package for the plans when verify is not selected', async () => {
      // ARRANGE
      const calls: string[][] = [];
      const recording: Exec = async (_command, args) => {
        calls.push(args);
      };
      // ACT
      await run({ integrations: ['github-ci'] }, { cwd, exec: recording, yes: true, detect: detectBranch('main') });
      // ASSERT
      expect(calls.flat().some((arg) => arg.startsWith('@hancrafted/typescript-ai-harness@'))).toBe(true);
    });

    it('skips the archgate cache when archgate is not selected', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['github-ci'];
      // ACT
      const { ci } = await generate(integrations);
      // ASSERT
      expect(usesCache(ci.jobs.static, '~/.archgate/bin')).toBe(false);
      expect(usesCache(ci.jobs.static, 'node_modules')).toBe(true);
    });
  });
});
