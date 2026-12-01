import type { Ctx } from '../../types';
import { HARNESS_COMMAND, exprString, indent, job, setupSteps, yamlString, type SetupOptions } from './steps';

const DETECT_BUILD = [
  '- name: Detect the build script',
  '  id: scripts',
  '  shell: node {0}',
  '  run: |',
  "    const fs = require('node:fs');",
  "    const scripts = JSON.parse(fs.readFileSync('package.json', 'utf8')).scripts ?? {};",
  "    fs.appendFileSync(process.env.GITHUB_OUTPUT, `build=${Object.hasOwn(scripts, 'build')}\\n`);",
];

const GATE_FAILS =
  "needs.static.result != 'success' || needs.unit.result != 'success' || (needs.build.result != 'success' && needs.build.result != 'skipped')";

type Facing = Pick<Ctx, 'facts' | 'selected'>;

function header(ctx: Facing): string[] {
  const branch = ctx.facts.defaultBranch;
  const mainRef = exprString(`refs/heads/${branch}`);
  return [
    'name: CI',
    '',
    `# Pushes to ${branch} and every pull request. A branch with an open pull request runs once, on the pull request.`,
    '# The gate job is the one check to require in branch protection.',
    'on:',
    '  push:',
    `    branches: [${yamlString(branch)}]`,
    '  pull_request:',
    '',
    'permissions:',
    '  contents: read',
    '',
    '# A newer push to a branch cancels its older run. A run on the default branch is never cancelled.',
    'concurrency:',
    '  group: ${{ github.workflow }}-${{ github.ref }}',
    `  cancel-in-progress: \${{ github.ref != ${mainRef} }}`,
    '',
    'jobs:',
  ];
}

interface CheckJob {
  id: string;
  setup: SetupOptions;
  steps: string[];
  /** Fields between the name and `runs-on`, for example `needs`. */
  head?: string[];
}

function checkJob({ id, setup, steps, head = [] }: CheckJob): string[] {
  return job(id, [
    `name: ${id}`,
    ...head,
    'runs-on: ubuntu-latest',
    'timeout-minutes: 15',
    ...(id === 'static' ? ['outputs:', '  build: ${{ steps.scripts.outputs.build }}'] : []),
    'steps:',
    ...indent([...setupSteps(setup), ...steps], 2),
  ]);
}

function gateJob(): string[] {
  return job('gate', [
    'name: gate',
    'needs: [static, unit, build]',
    'if: always()',
    'runs-on: ubuntu-latest',
    'steps:',
    '  - name: Require every check to have passed',
    `    if: ${GATE_FAILS}`,
    '    shell: node {0}',
    '    run: process.exit(1)',
    '  - name: All checks passed',
    '    shell: node {0}',
    "    run: console.log('static, unit and build passed')",
  ]);
}

/**
 * `ci.yml` of the Target: static, unit, build and gate. The checks themselves are the `verify` plans of the
 * installed harness package (`static`, `unit`), so a tool the Target did not select is skipped by name and CI
 * cannot drift from the local plans. Every step is one command or a Node script, never POSIX shell.
 */
export function ciWorkflow(ctx: Facing): string {
  const archgate = ctx.selected.includes('archgate');
  const lines = [
    ...header(ctx),
    ...checkJob({
      id: 'static',
      setup: { fullHistory: true, archgate },
      steps: [...DETECT_BUILD, '- name: Static checks', `  run: ${HARNESS_COMMAND} static`],
    }),
    '',
    ...checkJob({
      id: 'unit',
      setup: { fullHistory: false, archgate },
      steps: ['- name: Fast test suite', `  run: ${HARNESS_COMMAND} unit`],
    }),
    '',
    '  # Skipped when the project has no build script (decided by the static job).',
    ...checkJob({
      id: 'build',
      setup: { fullHistory: false, archgate },
      steps: ['- name: Build', '  run: npm run build'],
      head: ['needs: static', "if: needs.static.outputs.build == 'true'"],
    }),
    '',
    '  # Fails unless static and unit passed and build passed or was skipped, so a skipped job never stands in for a pass.',
    ...gateJob(),
  ];
  return `${lines.join('\n')}\n`;
}
