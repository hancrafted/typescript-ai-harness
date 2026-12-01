import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Detector } from './facts';
import { run } from './run';
import type { Answers, Exec } from './types';

// The generated root config is proven by the real `mh` binary (this repo's own
// devDependency), run the way the Target's `check:docs` script runs it.

const greenfield: Detector = async () => ({
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  existing: [],
});

const require = createRequire(import.meta.url);
const MH_CLI = join(dirname(require.resolve('@hancrafted/markdown-harness/package.json')), 'dist/packages/cli/cli.js');

let cwd: string;
let calls: { command: string; args: string[] }[];
const exec: Exec = async (command, args) => {
  calls.push({ command, args });
};

beforeEach(async () => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-mh-'));
  calls = [];
  // archgate lays down `.archgate/adrs/` with the real Core ADRs, which check:docs also governs.
  await run({ integrations: ['archgate', 'markdown-harness'] }, { cwd, exec, detect: greenfield });
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const write = (relative: string, contents: string): void => {
  mkdirSync(join(cwd, dirname(relative)), { recursive: true });
  writeFileSync(join(cwd, relative), contents);
};

const doc = (frontmatter: Record<string, string>): string => {
  const lines = Object.entries(frontmatter).map(([key, value]) => `${key}: ${value}`);
  return `${lines.length ? `---\n${lines.join('\n')}\n---\n\n` : ''}# Heading\n`;
};

/** Run every `mh` command of the Target's `check:docs` script; non-zero if any fails. */
function checkDocs(): number {
  const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
  const commands = pkg.scripts['check:docs']!.split('&&').map((command) => command.trim().split(/\s+/));
  for (const [bin, ...args] of commands) {
    expect(bin).toBe('mh');
    const result = spawnSync(process.execPath, [MH_CLI, ...args], { cwd, encoding: 'utf8' });
    if (result.status !== 0) return result.status ?? 1;
  }
  return 0;
}

describe('markdown-harness — success cases', () => {
  it('passes a corpus whose governed files carry their frontmatter', () => {
    // ARRANGE
    write('docs/decision-records/0001-tool.md', doc({ type: 'decision-record', title: 'Tool' }));
    write('docs/agents/domain.md', doc({ type: 'agent-doc' }));
    write('GLOSSARY.md', doc({ type: 'glossary' }));
    write('.archgate/adrs/PRJ-001-own.md', doc({ type: 'adr', title: 'Own decision' }));
    // ACT
    const status = checkDocs();
    // ASSERT
    expect(status).toBe(0);
  });

  it('installs markdown-harness as a devDependency on a ~ range', () => {
    // ARRANGE
    const install = calls.find((call) => call.command === 'npm' && call.args[0] === 'install');
    // ACT
    const dep = install?.args.find((arg) => arg.startsWith('@hancrafted/markdown-harness'));
    // ASSERT
    expect(install?.args).toContain('--save-dev');
    expect(dep).toBe('@hancrafted/markdown-harness@~0.0.7');
  });
});

describe('markdown-harness — fast lanes', () => {
  it('runs check:docs in verify:commit and verify when husky composes them', async () => {
    // ARRANGE
    const integrations: Answers['integrations'] = ['archgate', 'markdown-harness', 'husky'];
    // ACT
    await run({ integrations }, { cwd, exec, detect: greenfield });
    // ASSERT
    const { scripts } = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(scripts['verify:commit']).toContain('npm run check:docs');
    expect(scripts.verify).toContain('npm run check:docs');
  });

  it('leaves check:docs out of the lanes when markdown-harness is not selected', async () => {
    // ARRANGE
    const integrations: Answers['integrations'] = ['husky'];
    // ACT
    await run({ integrations }, { cwd, exec, detect: greenfield });
    // ASSERT
    const { scripts } = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(scripts['verify:commit']).not.toContain('check:docs');
    expect(scripts.verify).not.toContain('check:docs');
  });
});

describe('markdown-harness — failure cases', () => {
  it('fails a decision record without a title', () => {
    // ARRANGE
    write('docs/decision-records/0001-tool.md', doc({ type: 'decision-record' }));
    // ACT
    const status = checkDocs();
    // ASSERT
    expect(status).toBe(1);
  });
});

describe('markdown-harness — failure cases (governed paths)', () => {
  it('fails a decision record without type: decision-record', () => {
    // ARRANGE
    write('docs/decision-records/0001-tool.md', doc({ title: 'Tool' }));
    // ACT
    const status = checkDocs();
    // ASSERT
    expect(status).toBe(1);
  });

  it('fails a docs/agents file without type: agent-doc', () => {
    // ARRANGE
    write('docs/agents/domain.md', doc({ type: 'agent-guide' }));
    // ACT
    const status = checkDocs();
    // ASSERT
    expect(status).toBe(1);
  });

  it('fails a GLOSSARY.md without type: glossary', () => {
    // ARRANGE
    write('GLOSSARY.md', doc({}));
    // ACT
    const status = checkDocs();
    // ASSERT
    expect(status).toBe(1);
  });

  it('fails an archgate ADR without type: adr', () => {
    // ARRANGE
    write('.archgate/adrs/PRJ-001-own.md', doc({ title: 'Own decision' }));
    // ACT
    const status = checkDocs();
    // ASSERT
    expect(status).toBe(1);
  });
});

describe('markdown-harness — edge cases', () => {
  it('passes a markdown file without frontmatter at an ungoverned path', () => {
    // ARRANGE
    write('notes/idea.md', doc({}));
    write('docs/guide.md', doc({}));
    write('docs/GLOSSARY.md', doc({}));
    // ACT
    const status = checkDocs();
    // ASSERT
    expect(status).toBe(0);
  });

  it('checks only the root corpus when archgate is not selected', async () => {
    // ARRANGE
    rmSync(join(cwd, '.archgate'), { recursive: true, force: true });
    await run({ integrations: ['markdown-harness'] }, { cwd, exec, detect: greenfield });
    write('GLOSSARY.md', doc({ type: 'glossary' }));
    // ACT
    const status = checkDocs();
    // ASSERT
    expect(status).toBe(0);
  });

  it('keeps a root config the project already has', async () => {
    // ARRANGE
    write('markdown-harness.config.yaml', 'frontmatter:\n  rules: []\n');
    // ACT
    await run({ integrations: ['markdown-harness'] }, { cwd, exec, detect: greenfield });
    // ASSERT
    expect(readFileSync(join(cwd, 'markdown-harness.config.yaml'), 'utf8')).toBe('frontmatter:\n  rules: []\n');
  });
});
