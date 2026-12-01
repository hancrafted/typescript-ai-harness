import type { Ctx } from '../../types';
import { CACHE, GITHUB_SCRIPT, HARNESS_COMMAND, indent, job, setupSteps } from './steps';

const HARNESS_PACKAGE_COMMAND = 'npx typescript-ai-harness';

/** A job another Integration adds to the nightly run; `report` waits for it and files an issue when it fails. */
export interface NightlyJob {
  id: string;
  /** The job body as `name: ...` lines, unindented. */
  body: string[];
}

const MUTATION_CACHE = '.fallow';

function mutationJob(archgate: boolean): NightlyJob {
  return {
    id: 'mutation',
    body: [
      'name: mutation gate',
      'runs-on: ubuntu-latest',
      'timeout-minutes: 120',
      'steps:',
      ...indent(setupSteps({ fullHistory: true, archgate }), 2),
      '  - name: Restore the mutation cache',
      `    uses: ${CACHE}`,
      '    with:',
      `      path: ${MUTATION_CACHE}`,
      '      key: mutation-${{ runner.os }}-${{ github.sha }}',
      '      restore-keys: mutation-${{ runner.os }}-',
      '  - name: Mutation testing over the whole codebase',
      `    run: ${HARNESS_PACKAGE_COMMAND} mutation --gate`,
    ],
  };
}

/**
 * The nightly slot: jobs of other Integrations that run beside the slow lane. The mutation gate (the whole
 * codebase, not only the changed code) is a job of its own; it fails under the score threshold.
 */
export function extraNightlyJobs(ctx: Pick<Ctx, 'selected'>): NightlyJob[] {
  return ctx.selected.includes('mutation') ? [mutationJob(ctx.selected.includes('archgate'))] : [];
}

const ISSUE_SCRIPT = [
  "const title = 'Nightly run failed';",
  'const run = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}/actions/runs/${context.runId}`;',
  'const body = `The nightly run failed on ${context.sha}: ${run}`;',
  "const open = await github.paginate(github.rest.issues.listForRepo, { ...context.repo, state: 'open', per_page: 100 });",
  'if (open.some((issue) => issue.title === title && !issue.pull_request)) return;',
  "await github.rest.issues.create({ ...context.repo, title, body, labels: ['needs-triage'] });",
];

function reportJob(needs: string[]): string[] {
  return job('report', [
    'name: file an issue',
    `needs: [${needs.join(', ')}]`,
    "if: always() && contains(needs.*.result, 'failure')",
    'runs-on: ubuntu-latest',
    'permissions:',
    '  issues: write',
    'steps:',
    '  - name: File the failure',
    `    uses: ${GITHUB_SCRIPT}`,
    '    with:',
    '      script: |',
    ...indent(ISSUE_SCRIPT, 8),
  ]);
}

function slowJob(archgate: boolean): string[] {
  return job('slow', [
    'name: slow lane and test budget',
    'runs-on: ubuntu-latest',
    'timeout-minutes: 60',
    'steps:',
    ...indent(setupSteps({ fullHistory: true, archgate }), 2),
    '  - name: Slow lane and test budget',
    `    run: ${HARNESS_COMMAND} nightly`,
  ]);
}

const HEADER = [
  'name: Nightly',
  '',
  '# The checks too slow for every pull request. A failure files one `needs-triage` issue, not a failed merge.',
  'on:',
  '  schedule:',
  "    - cron: '0 3 * * *'",
  '  workflow_dispatch:',
  '',
  'permissions:',
  '  contents: read',
  '',
  'concurrency:',
  '  group: ${{ github.workflow }}',
  '  cancel-in-progress: false',
  '',
  'jobs:',
];

/**
 * `nightly.yml` of the Target: the checks too slow for every pull request, and an issue when one fails. The
 * `slow` job runs the `verify nightly` plan: the whole slow lane and the fast suite for its time budget.
 */
export function nightlyWorkflow(ctx: Pick<Ctx, 'facts' | 'selected'>): string {
  const extra = extraNightlyJobs(ctx);
  const needs = ['slow', ...extra.map((extraJob) => extraJob.id)];
  const lines = [
    ...HEADER,
    ...slowJob(ctx.selected.includes('archgate')),
    ...extra.flatMap((extraJob) => ['', ...job(extraJob.id, extraJob.body)]),
    '',
    ...reportJob(needs),
  ];
  return `${lines.join('\n')}\n`;
}
