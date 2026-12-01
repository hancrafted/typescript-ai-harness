import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { HARNESS_VERSION } from '../harness-config';
import { gitEnv } from '../verify/git-env';
import { renderCommand, type RenderIo } from './command';
import type { RenderReport } from './report';

let project: string;
let out: string;
let printed: string[];
let errors: string[];

const io = (): RenderIo => ({
  cwd: project,
  print: (text) => printed.push(text),
  printError: (text) => errors.push(text),
});

const touch = (relative: string, contents: string): void => {
  mkdirSync(path.join(project, relative, '..'), { recursive: true });
  writeFileSync(path.join(project, relative), contents);
};

const git = (...args: string[]): void => {
  execFileSync('git', args, { cwd: project, stdio: 'ignore', env: gitEnv() });
};

const report = (): RenderReport => JSON.parse(readFileSync(path.join(out, 'report.json'), 'utf8')) as RenderReport;
const rendered = (relative: string): string => readFileSync(path.join(out, 'target', relative), 'utf8');
const entry = (relative: string) => report().files.find((file) => file.path === relative);

/** A 0.1.x Target: ESLint, Prettier, the retired GEN ADRs, a user ADR and old hooks. */
function brownfield(): void {
  touch('package.json', JSON.stringify({ name: 'old', devDependencies: { eslint: '^9.0.0', prettier: '^3.0.0' } }));
  touch('eslint.config.mjs', 'export default [];\n');
  touch('.prettierrc.json', '{}\n');
  touch('.archgate/adrs/GEN-001-adr.md', '# old\n');
  touch('.archgate/adrs/GEN-001-adr.rules.ts', '');
  touch('.archgate/adrs/GEN-003-our-own.md', '# ours\n');
  touch('.husky/pre-commit', 'npm run verify:commit\n');
}

beforeEach(() => {
  project = mkdtempSync(path.join(tmpdir(), 'harness-render-project-'));
  out = path.join(mkdtempSync(path.join(tmpdir(), 'harness-render-out-')), 'render');
  printed = [];
  errors = [];
});

afterEach(() => {
  rmSync(project, { recursive: true, force: true });
  rmSync(path.dirname(out), { recursive: true, force: true });
});

describe('success cases', () => {
  it('renders the greenfield harness of its own version into <out>/target, even for a brownfield project', async () => {
    // ARRANGE
    brownfield();
    // ACT
    const code = await renderCommand([out], io());
    // ASSERT
    expect(code).toBe(0);
    expect(report().harnessVersion).toBe(HARNESS_VERSION);
    expect(existsSync(path.join(out, 'target', '.oxlintrc.json'))).toBe(true);
    expect(rendered('AGENTS.md')).toContain('harness:begin');
    expect(existsSync(path.join(out, 'target', 'eslint.config.mjs'))).toBe(false);
  });

  it('names how the harness owns each rendered file', async () => {
    // ARRANGE
    brownfield();
    // ACT
    await renderCommand([out], io());
    // ASSERT
    const owners = Object.fromEntries(report().files.map((file) => [file.path, file.owner]));
    expect(owners).toMatchObject({
      'harness.config.json': 'seeded',
      '.oxlintrc.json': 'tool',
      '.claude/settings.json': 'merged',
      'AGENTS.md': 'block',
      '.husky/pre-commit': 'tool',
      '.gitignore': 'lines',
      '.archgate/adrs/HADR-001-adr-content.md': 'tool',
      '.claude/rules/hadr-002-adr-layout-and-frontmatter.md': 'symlink',
    });
    expect(entry('AGENTS.md')).toMatchObject({ marker: 'html' });
    expect(entry('.npmrc')).toMatchObject({ owner: 'block', marker: 'hash' });
    expect(entry('package.json')?.patch).toEqual({ engines: { node: '>=24 <25 || >=26' } });
  });

  it('lists what the project must install and run, and the package.json scripts the harness sets', async () => {
    // ARRANGE
    brownfield();
    // ACT
    await renderCommand([out], io());
    // ASSERT
    const { devDependencies, commands, scripts } = report();
    expect(devDependencies).toEqual(expect.arrayContaining(['oxlint', 'oxfmt', 'fallow@3.51.0']));
    expect(commands).toContain('npx husky');
    expect(scripts.verify).toMatch(/^typescript-ai-harness verify /);
  });

  it('reads the facts of the project: default branch, zone globs and the brownfield findings', async () => {
    // ARRANGE
    brownfield();
    git('init', '--quiet');
    git('remote', 'add', 'origin', 'git@github.com:acme/app.git');
    git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/trunk');
    const zoneGlobs = { core: { globs: ['src/core/**'] } };
    touch('harness.config.json', JSON.stringify({ zoneGlobs }));
    // ACT
    await renderCommand([out], io());
    // ASSERT
    expect(rendered('.github/workflows/ci.yml')).toContain('trunk');
    expect(rendered('.fallowrc.json')).toContain('src/core/**');
    expect(report().existing.map((finding) => finding.where)).toContain('eslint.config.mjs');
  });

  it('lists the retired harness ADRs of the project and keeps user ADRs off the list', async () => {
    // ARRANGE
    brownfield();
    // ACT
    await renderCommand([out], io());
    // ASSERT
    expect(report().retiredAdrs).toEqual(['GEN-001-adr.md', 'GEN-001-adr.rules.ts']);
  });

  it('renders an optional ADR pack when --packs names it', async () => {
    // ARRANGE
    brownfield();
    // ACT
    await renderCommand([out, '--packs', 'hmod'], io());
    // ASSERT
    expect(report().packs).toEqual(['hmod']);
    expect(readdirSync(path.join(out, 'target', '.archgate', 'adrs')).some((f) => f.startsWith('HMOD-001'))).toBe(true);
  });
});

describe('failure cases', () => {
  it('refuses an output folder that is not empty and writes nothing', async () => {
    // ARRANGE
    brownfield();
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, 'keep.txt'), 'x');
    // ACT
    const code = await renderCommand([out], io());
    // ASSERT
    expect(code).toBe(2);
    expect(errors.join('\n')).toContain('not empty');
    expect(readdirSync(out)).toEqual(['keep.txt']);
  });

  it('prints the usage when the output folder is missing', async () => {
    // ARRANGE
    brownfield();
    // ACT
    const code = await renderCommand([], io());
    // ASSERT
    expect(code).toBe(2);
    expect(errors.join('\n')).toContain('usage: typescript-ai-harness render <out-dir>');
  });
});

describe('edge cases', () => {
  it('never changes the project it reads', async () => {
    // ARRANGE
    brownfield();
    const before = readdirSync(project, { recursive: true, encoding: 'utf8' }).sort((a, b) => a.localeCompare(b));
    // ACT
    await renderCommand([out], io());
    // ASSERT
    expect(readdirSync(project, { recursive: true, encoding: 'utf8' }).sort((a, b) => a.localeCompare(b))).toEqual(
      before,
    );
    expect(readFileSync(path.join(project, '.husky/pre-commit'), 'utf8')).toBe('npm run verify:commit\n');
  });

  it('resolves a relative output folder against the project', async () => {
    // ARRANGE
    brownfield();
    // ACT
    const code = await renderCommand(['.harness-render'], io());
    // ASSERT
    expect(code).toBe(0);
    expect(existsSync(path.join(project, '.harness-render', 'report.json'))).toBe(true);
  });
});
