import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Detector } from './facts';
import { harnessAdrs } from './integrations/archgate';
import type { Label, LabelTracker } from './labels';
import { run, type RunOpts } from './run';
import type { Answers, Exec } from './types';

// Agent docs are proven at the run() seam: the files a Target ends up with, the
// labels the tracker port is asked to create, and the follow-ups run() reports.
// The tracker is a fake, so no test ever reaches GitHub.

const greenfield: Detector = async () => ({
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  existing: [],
});

const require = createRequire(import.meta.url);
const MH_CLI = join(dirname(require.resolve('@hancrafted/markdown-harness/package.json')), 'dist/packages/cli/cli.js');

const TRIAGE = ['needs-triage', 'needs-info', 'ready-for-agent', 'ready-for-human', 'wontfix'];
const WAYFINDER = [
  'wayfinder:map',
  'wayfinder:research',
  'wayfinder:prototype',
  'wayfinder:grilling',
  'wayfinder:task',
];

interface FakeTracker extends LabelTracker {
  created: string[];
  listed: number;
}

/** A tracker that has `existing` labels, or cannot be reached when `existing` is undefined. */
function fakeTracker(existing: string[] | undefined): FakeTracker {
  const tracker: FakeTracker = {
    created: [],
    listed: 0,
    listLabels: async () => {
      tracker.listed += 1;
      return existing;
    },
    createLabel: async (_cwd: string, label: Label) => {
      tracker.created.push(label.name);
    },
  };
  return tracker;
}

const exec: Exec = async () => undefined;
const DOCS: Answers = { integrations: ['archgate', 'markdown-harness', 'agent-docs'] };

let cwd: string;
let tracker: FakeTracker;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-agent-docs-'));
  tracker = fakeTracker([]);
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const runIn = (target: string, answers: Answers, opts: Partial<RunOpts> = {}) =>
  run(answers, { cwd: target, exec, detect: greenfield, tracker, ...opts });
const read = (relative: string, root = cwd): string => readFileSync(join(root, relative), 'utf8');
const write = (relative: string, contents: string): void => {
  mkdirSync(join(cwd, dirname(relative)), { recursive: true });
  writeFileSync(join(cwd, relative), contents);
};
const agentDocs = (root = cwd): string[] => readdirSync(join(root, 'docs/agents')).sort();

/** Run every `mh` command of the Target's `check:docs` script; non-zero if any fails. */
function checkDocs(): number {
  const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> };
  for (const command of pkg.scripts['check:docs'].split('&&')) {
    const [, ...args] = command.trim().split(/\s+/);
    const result = spawnSync(process.execPath, [MH_CLI, ...args], { cwd, encoding: 'utf8' });
    if (result.status !== 0) return result.status ?? 1;
  }
  return 0;
}

describe('agent docs — success cases', () => {
  it('writes the docs/agents templates and they pass check:docs', async () => {
    // ARRANGE
    const answers = DOCS;
    // ACT
    await runIn(cwd, answers);
    // ASSERT
    expect(agentDocs()).toEqual(['domain.md', 'grilling-voice.md', 'issue-tracker.md', 'triage-labels.md']);
    expect(checkDocs()).toBe(0);
  });

  it('tells domain-modeling where decision records go and keeps the glossary type in AGENTS.md', async () => {
    // ARRANGE
    const answers = DOCS;
    // ACT
    await runIn(cwd, answers);
    // ASSERT
    const agents = read('AGENTS.md');
    expect(agents).toContain('<!-- harness:begin -->');
    expect(agents).toContain('`/domain-modeling`');
    expect(agents).toContain('`docs/decision-records/`');
    expect(agents).toContain('`type: decision-record`');
    expect(agents).toContain('`type: glossary`');
    for (const rule of ['`/commit`', '`/tdd`', '`npm run verify`', '`/drive`']) expect(agents).toContain(rule);
  });

  it('puts the decision-records override in docs/agents/domain.md', async () => {
    // ARRANGE
    const answers = DOCS;
    // ACT
    await runIn(cwd, answers);
    // ASSERT
    const domain = read('docs/agents/domain.md');
    expect(domain).toContain('`docs/decision-records/`');
    expect(domain).toContain('type: decision-record');
    expect(domain).toContain('type: glossary');
  });

  it('lists every installed harness ADR in CODING_STANDARDS.md', async () => {
    // ARRANGE
    const answers: Answers = { ...DOCS, archgate: { packs: ['hmod'] } };
    // ACT
    await runIn(cwd, answers);
    // ASSERT
    const standards = read('CODING_STANDARDS.md');
    const installed = harnessAdrs(['hmod']);
    expect(installed.some((adr) => adr.id.startsWith('HMOD-'))).toBe(true);
    for (const adr of installed) {
      expect(standards).toContain(`.archgate/adrs/${adr.doc}`);
      expect(existsSync(join(cwd, '.archgate/adrs', adr.doc))).toBe(true);
    }
  });

  it('creates only the triage and wayfinder labels the tracker lacks', async () => {
    // ARRANGE
    tracker = fakeTracker(['wontfix', 'wayfinder:map', 'bug']);
    // ACT
    const { notices } = await runIn(cwd, DOCS);
    // ASSERT
    const expected = [...TRIAGE, ...WAYFINDER].filter((name) => name !== 'wontfix' && name !== 'wayfinder:map');
    expect(tracker.created.sort()).toEqual(expected.sort());
    expect(notices).toEqual([]);
  });
});

describe('agent docs — failure cases', () => {
  it('prints the gh label commands in the summary when gh cannot reach the tracker', async () => {
    // ARRANGE
    tracker = fakeTracker(undefined);
    // ACT
    const { notices } = await runIn(cwd, DOCS);
    // ASSERT
    expect(tracker.created).toEqual([]);
    const printed = notices.join('\n');
    for (const name of [...TRIAGE, ...WAYFINDER]) expect(printed).toContain(`gh label create "${name}"`);
  });

  it('prints the command of a label whose create fails and keeps the others', async () => {
    // ARRANGE
    tracker = fakeTracker([]);
    const createLabel = tracker.createLabel.bind(tracker);
    tracker.createLabel = async (target, label) => {
      if (label.name === 'wontfix') throw new Error('forbidden');
      await createLabel(target, label);
    };
    // ACT
    const { notices } = await runIn(cwd, DOCS);
    // ASSERT
    expect(tracker.created).toHaveLength(TRIAGE.length + WAYFINDER.length - 1);
    expect(notices.join('\n')).toContain('gh label create "wontfix"');
    expect(notices.join('\n')).not.toContain('gh label create "needs-triage"');
  });

  it('prints the commands when no tracker port is given, so nothing reaches GitHub by default', async () => {
    // ARRANGE
    const opts: Partial<RunOpts> = { tracker: undefined };
    // ACT
    const { notices } = await runIn(cwd, DOCS, opts);
    // ASSERT
    expect(notices.join('\n')).toContain('gh label create "needs-triage"');
  });
});

describe('agent docs — edge cases', () => {
  it('replaces only the managed block of an existing AGENTS.md on a re-run', async () => {
    // ARRANGE
    write('AGENTS.md', '# My project\n\nOwn rule above.\n');
    await runIn(cwd, DOCS);
    const first = read('AGENTS.md');
    write('AGENTS.md', `${first}\nOwn rule below.\n`);
    // ACT
    await runIn(cwd, DOCS);
    // ASSERT
    const second = read('AGENTS.md');
    expect(second.startsWith('# My project\n\nOwn rule above.\n')).toBe(true);
    expect(second.endsWith('\nOwn rule below.\n')).toBe(true);
    expect(second.match(/harness:begin/g)).toHaveLength(1);
    expect(second).toBe(`${first}\nOwn rule below.\n`);
  });

  it('writes the same docs/agents files into two different projects', async () => {
    // ARRANGE
    const other = mkdtempSync(join(tmpdir(), 'harness-agent-docs-other-'));
    write('package.json', '{ "name": "first-project" }\n');
    writeFileSync(join(other, 'package.json'), '{ "name": "second-project" }\n');
    // ACT
    await runIn(cwd, DOCS);
    await runIn(other, DOCS, { detect: async () => ({ ...(await greenfield(other)), defaultBranch: 'trunk' }) });
    // ASSERT
    for (const doc of agentDocs()) {
      expect(read(`docs/agents/${doc}`)).toBe(read(`docs/agents/${doc}`, other));
      expect(read(`docs/agents/${doc}`)).not.toContain('first-project');
    }
    rmSync(other, { recursive: true, force: true });
  });

  it('leaves the grilling format to drive', async () => {
    // ARRANGE
    const answers = DOCS;
    // ACT
    await runIn(cwd, answers);
    // ASSERT
    expect(existsSync(join(cwd, 'docs/agents/grilling-format.md'))).toBe(false);
    expect(read('AGENTS.md')).toContain('`docs/agents/grilling-format.md`');
  });

  it('writes no CODING_STANDARDS.md and no standards pointer without archgate', async () => {
    // ARRANGE
    const answers: Answers = { integrations: ['agent-docs'] };
    // ACT
    await runIn(cwd, answers);
    // ASSERT
    expect(existsSync(join(cwd, 'CODING_STANDARDS.md'))).toBe(false);
    expect(read('AGENTS.md')).not.toContain('CODING_STANDARDS.md');
  });

  it('keeps a CLAUDE.md the project already has and creates one that imports AGENTS.md', async () => {
    // ARRANGE
    const other = mkdtempSync(join(tmpdir(), 'harness-agent-docs-claude-'));
    write('CLAUDE.md', '# Own\n');
    // ACT
    await runIn(cwd, DOCS);
    await runIn(other, DOCS);
    // ASSERT
    expect(read('CLAUDE.md')).toBe('# Own\n');
    expect(read('CLAUDE.md', other)).toBe('@AGENTS.md\n');
    rmSync(other, { recursive: true, force: true });
  });

  it('asks the tracker nothing in a dry run', async () => {
    // ARRANGE
    const opts: Partial<RunOpts> = { dryRun: true };
    // ACT
    await runIn(cwd, DOCS, opts);
    // ASSERT
    expect(tracker.listed).toBe(0);
    expect(tracker.created).toEqual([]);
  });
});
