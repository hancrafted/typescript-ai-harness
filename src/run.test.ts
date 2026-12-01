import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { detect as realDetect } from './detect';
import type { Detector, Facts } from './facts';
import { run as realRun, type RunOpts } from './run';
import type { Answers, Exec } from './types';

// Most tests assert what a greenfield Target ends up with, so facts are fixed;
// re-runs over an already-harnessed Target would otherwise stop as brownfield.
const greenfield: Detector = async () => ({
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  existing: [],
});
const run = (answers: Answers, opts: RunOpts) => realRun(answers, { detect: greenfield, ...opts });

// The workhorse seam: run() against a temp dir with a stubbed exec, so tests
// assert the harness a target ends up with — files, package.json, invoked
// commands — never the internal Action[] shape (Testing Decisions).

let cwd: string;
let calls: { command: string; args: string[] }[];
let exec: Exec;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-'));
  calls = [];
  exec = vi.fn(async (command: string, args: string[]) => {
    calls.push({ command, args });
  });
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

interface PkgShape {
  name: string;
  version?: string;
  dependencies?: Record<string, string>;
  scripts: Record<string, string>;
}

const read = (relative: string): string => readFileSync(join(cwd, relative), 'utf8');
const has = (relative: string): boolean => existsSync(join(cwd, relative));
const readPkg = (): PkgShape => JSON.parse(read('package.json')) as PkgShape;
const npmInstall = (): { command: string; args: string[] } | undefined =>
  calls.find((c) => c.command === 'npm' && c.args[0] === 'install');

const FULL: Answers = {
  integrations: ['archgate', 'oxlint', 'oxfmt', 'vitest', 'knip', 'fallow', 'husky', 'trivy'],
  oxlint: { rules: ['complexity', 'max-lines-per-function', 'max-params', 'max-depth', 'max-lines'] },
  oxfmt: {},
  vitest: {},
  husky: { hooks: ['pre-commit', 'pre-push'] },
  knip: {},
  fallow: {},
  trivy: {},
};

describe('run — materialized files', () => {
  it('writes each tool-owned config with the chosen sub-options injected', async () => {
    await run(FULL, { cwd, exec });

    const oxlintConfig = JSON.parse(read('.oxlintrc.json'));
    expect(oxlintConfig.rules.complexity).toEqual(['error', { max: 7 }]);
    expect(oxlintConfig.rules['max-lines-per-function']).toEqual(['error', { max: 30 }]);

    const oxfmtConfig = JSON.parse(read('.oxfmtrc.json'));
    expect(oxfmtConfig.printWidth).toBe(120);
    expect(oxfmtConfig.sortImports).toBeDefined();

    expect(read('vitest.config.ts')).toContain("provider: 'v8'");
    expect(read('.husky/pre-commit')).toContain('verify:commit');
    expect(read('.husky/pre-push')).toContain('npm run verify');
    expect(has('.husky/commit-msg')).toBe(false); // deselected by default
    expect(has('tsconfig.json')).toBe(true);
    expect(read('.gitignore')).toContain('node_modules/');
    expect(read('.gitignore')).toContain('.env');
    expect(read('.gitignore')).toContain('coverage/');
  });

  it('writes commit-msg hook only when selected', async () => {
    await run({ ...FULL, husky: { hooks: ['commit-msg'] } }, { cwd, exec });
    expect(read('.husky/commit-msg')).toContain('Conventional Commits');
    expect(has('.husky/pre-commit')).toBe(false);
  });
});

describe('run — package.json surgical merge', () => {
  it('sets the tool scripts and preserves everything else', async () => {
    writeFileSync(
      join(cwd, 'package.json'),
      JSON.stringify({
        name: 'my-project',
        version: '1.2.3',
        dependencies: { left: '^1.0.0' },
        scripts: { start: 'node server.js' },
      }),
    );

    await run(FULL, { cwd, exec });
    const pkg = readPkg();

    expect(pkg.name).toBe('my-project');
    expect(pkg.version).toBe('1.2.3');
    expect(pkg.dependencies).toEqual({ left: '^1.0.0' });
    expect(pkg.scripts.start).toBe('node server.js');
    expect(pkg.scripts.verify).toBeDefined();
    expect(pkg.scripts['verify:commit']).toBeDefined();
    expect(pkg.scripts.prepare).toBe('husky');
    expect(pkg.scripts.format).toBe('oxfmt .');
    expect(pkg.scripts.test).toBe('vitest run');
  });

  it('auto-inits a minimal package.json when none exists', async () => {
    await run(FULL, { cwd, exec });
    const pkg = readPkg();
    expect(pkg.name).toBe(basename(cwd));
    expect(pkg.scripts.verify).toBeDefined();
  });
});

describe('run — cross-Integration composition', () => {
  it('verify / verify:commit contain only the selected Integrations', async () => {
    await run(
      {
        integrations: ['oxlint', 'vitest', 'husky'],
        oxlint: { rules: ['complexity'] },
        vitest: {},
        husky: { hooks: ['pre-commit', 'pre-push'] },
      },
      { cwd, exec },
    );
    const pkg = readPkg();
    expect(pkg.scripts.verify).toBe('oxlint --type-aware . && tsc --noEmit && vitest run');
    expect(pkg.scripts['verify:commit']).toBe('lint-staged && tsc --noEmit && vitest run');
  });

  it('lint-staged runs oxfmt and non-type-aware oxlint only; verify runs oxlint type-aware once', async () => {
    await run(FULL, { cwd, exec });
    const staged = JSON.stringify(JSON.parse(read('.lintstagedrc.json')));
    expect(staged).toContain('oxlint --fix');
    expect(staged).toContain('oxfmt --write');
    expect(staged).not.toContain('--type-aware');
    expect(readPkg().scripts.verify).toContain('oxlint --type-aware .');
    expect(readPkg().scripts['verify:commit']).not.toContain('oxlint');
  });

  it('excludes the tool-owned archgate code from oxfmt only when archgate is selected', async () => {
    await run(FULL, { cwd, exec });
    expect(JSON.parse(read('.oxfmtrc.json')).ignorePatterns).toContain('.archgate/**/*.ts');
    rmSync(join(cwd, '.oxfmtrc.json'));
    await run({ integrations: ['oxfmt'], oxfmt: {} }, { cwd, exec });
    expect(JSON.parse(read('.oxfmtrc.json')).ignorePatterns).not.toContain('.archgate/**/*.ts');
  });
});

describe('run — knip integration', () => {
  it('installs knip, writes knip.json, adds the script, and joins the verify chain', async () => {
    await run(FULL, { cwd, exec });
    expect(npmInstall()?.args).toContain('knip');
    expect(readPkg().scripts.knip).toBe('knip');
    // Composed by husky as a pre-push gate (not verify:commit, not lint-staged).
    expect(readPkg().scripts.verify).toContain('&& knip');
    expect(readPkg().scripts['verify:commit']).not.toContain('knip');
    // archgate is selected in FULL, so its executed-but-unimported rules files
    // are declared as entry points (ADR-0008 cross-Integration composition).
    const config = JSON.parse(read('knip.json'));
    expect(config.entry).toEqual(['.archgate/adrs/*.rules.ts']);
    expect(config.project).toContain('.archgate/**/*.ts');
    expect(config.ignoreExportsUsedInFile).toBe(true);
  });

  it('omits the archgate entry point when archgate is not selected', async () => {
    await run({ integrations: ['knip'], knip: {} }, { cwd, exec });
    const config = JSON.parse(read('knip.json'));
    expect(config.entry).toBeUndefined();
    expect(config.project).toEqual(['src/**/*.ts', '*.ts']);
  });
});

describe('run — fallow integration', () => {
  it('installs fallow, writes its config, ignores its cache, and joins the verify chain', async () => {
    await run(FULL, { cwd, exec });
    expect(npmInstall()?.args).toContain('fallow@3.51.0');
    expect(readPkg().scripts.boundaries).toBe('fallow dead-code');
    expect(readPkg().scripts.verify).toContain('&& npm run boundaries');
    expect(readPkg().scripts['verify:commit']).not.toContain('boundaries');
    expect(read('.gitignore')).toContain('.fallow/');
    const config = JSON.parse(read('.fallowrc.json'));
    expect(config.boundaries.coverage.requireAllFiles).toBe(true);
    expect(config.rules['boundary-violation']).toBe('error');
    expect(has('harness-hmod.rulepack.json')).toBe(false);
  });

  it('adds the HMOD rule pack and the classifier pass when the hmod pack is selected', async () => {
    await run({ ...FULL, archgate: { packs: ['hmod'] } }, { cwd, exec });
    expect(readPkg().scripts.boundaries).toBe(
      'fallow dead-code && fallow dead-code --config .fallowrc.classifiers.json',
    );
    expect(JSON.parse(read('.fallowrc.json')).rulePacks).toEqual(['./harness-hmod.rulepack.json']);
    expect(has('.fallowrc.classifiers.json')).toBe(true);
  });

  it('builds the zones from the zoneGlobs the Target already holds', async () => {
    const zoneGlobs = { shared: { globs: ['src/shared/**'] }, app: { globs: ['src/app/**'], allow: ['shared'] } };
    await run(FULL, { cwd, exec, detect: async (dir) => ({ ...(await greenfield(dir)), zoneGlobs }) });
    const { zones, rules } = JSON.parse(read('.fallowrc.json')).boundaries;
    expect(zones.map((zone: { name: string }) => zone.name)).toEqual(['tests', 'shared', 'app']);
    expect(rules).toContainEqual(expect.objectContaining({ from: 'shared', allow: ['shared'] }));
    expect(rules).toContainEqual(expect.objectContaining({ from: 'app', allow: ['app', 'shared'] }));
  });
});

describe('run — trivy integration', () => {
  it('ships the security workflow as a CI-only scan (no dep, no script, not in verify)', async () => {
    await run(FULL, { cwd, exec });
    const workflow = read('.github/workflows/security.yml');
    expect(workflow).toContain('aquasecurity/trivy-action');
    expect(workflow).toContain('scan-type: fs');
    // trivy is a standalone binary, not an npm package, and stays out of verify.
    expect(npmInstall()?.args).not.toContain('trivy');
    expect(readPkg().scripts.trivy).toBeUndefined();
    expect(readPkg().scripts.verify).not.toContain('trivy');
  });
});

describe('run — oxlint rule injection', () => {
  it('injects only the selected clean-code rules', async () => {
    await run({ integrations: ['oxlint'], oxlint: { rules: ['complexity', 'max-depth'] } }, { cwd, exec });
    const { rules } = JSON.parse(read('.oxlintrc.json'));
    expect(rules.complexity).toEqual(['error', { max: 7 }]);
    expect(rules['max-depth']).toEqual(['error', { max: 3 }]);
    expect(rules['max-params']).toBeUndefined();
    expect(rules['max-lines-per-function']).toBeUndefined();
  });

  it('offers all five clean-code rules by default and installs the type-aware backend', async () => {
    await run({ integrations: ['oxlint'] }, { cwd, exec });
    const { rules } = JSON.parse(read('.oxlintrc.json'));
    for (const rule of ['complexity', 'max-lines-per-function', 'max-params', 'max-depth', 'max-lines']) {
      expect(rules[rule]).toBeDefined();
    }
    expect(npmInstall()?.args).toEqual(expect.arrayContaining(['oxlint', 'oxlint-tsgolint']));
    expect(readPkg().scripts.lint).toBe('oxlint --type-aware .');
  });
});

describe('run — removed integrations', () => {
  it('leaves no ESLint or Prettier file, dependency or script behind', async () => {
    await run(FULL, { cwd, exec, yes: true });
    for (const file of ['eslint.config.mjs', '.prettierrc.json', '.prettierignore']) expect(has(file)).toBe(false);
    const everything = JSON.stringify([npmInstall()?.args, readPkg().scripts]);
    expect(everything).not.toMatch(/eslint|prettier/);
  });
});

describe('run — every tool config excludes agent and worktree folders', () => {
  it.each(['.agents/**', '.claude/**', '.worktrees/**'])('excludes %s', async (glob) => {
    await run(FULL, { cwd, exec, yes: true });
    expect(JSON.parse(read('.oxlintrc.json')).ignorePatterns).toContain(glob);
    expect(JSON.parse(read('.oxfmtrc.json')).ignorePatterns).toContain(glob);
    expect(JSON.parse(read('knip.json')).ignore).toContain(glob);
    expect(read('vitest.config.ts')).toContain(`'${glob}'`);
  });

  it('tells knip to ignore dependencies only skills use', async () => {
    await run(FULL, { cwd, exec, yes: true });
    expect(JSON.parse(read('knip.json')).ignoreDependencies).toContain('yaml');
  });
});

describe('run — TypeScript policy', () => {
  const typescriptSpec = (): string | undefined => npmInstall()?.args.find((a) => a.startsWith('typescript'));
  const facts =
    (over: Partial<Facts>): Detector =>
    async (dir) => ({ ...(await greenfield(dir)), ...over });
  const noticeLogs: string[] = [];
  const log = (message: string): number => noticeLogs.push(message);

  it('installs TypeScript 7 in a project without an API-dependent tool', async () => {
    await run({ integrations: ['vitest'] }, { cwd, exec });
    expect(typescriptSpec()).toBe('typescript@7');
  });

  it('installs TypeScript 6 and prints a notice for an API-dependent tool', async () => {
    noticeLogs.length = 0;
    await run({ integrations: [] }, { cwd, exec, log, detect: facts({ apiDependentTools: ['ts-jest'] }) });
    expect(typescriptSpec()).toBe('typescript@6');
    expect(noticeLogs.find((m) => m.startsWith('notice'))).toMatch(/ts-jest/);
  });

  it('never downgrades an installed newer TypeScript', async () => {
    await run({ integrations: [] }, { cwd, exec, detect: facts({ apiDependentTools: ['next'], typescriptMajor: 7 }) });
    expect(typescriptSpec()).toBeUndefined();
  });
});

describe('run — external commands', () => {
  it('installs pinned archgate and never shells out to `archgate init` (v4 direct-write)', async () => {
    await run(FULL, { cwd, exec }); // no --yes → interactive

    const install = npmInstall();
    expect(install?.args).toEqual(expect.arrayContaining(['install', '--save-dev']));
    for (const dep of ['typescript@7', 'oxlint', 'oxfmt', 'vitest', 'husky', 'lint-staged']) {
      expect(install?.args).toContain(dep);
    }
    // archgate is version-pinned, not installed bare/latest (US-14/15).
    expect(install?.args.some((a) => a.startsWith('archgate@'))).toBe(true);
    expect(install?.args).not.toContain('archgate');

    // v4 retired the `archgate init` shell-out; husky's `npx husky` is the only
    // run-command left, and install still precedes it (its binary must exist).
    const cmdLine = (c: { command: string; args: string[] }) => `${c.command} ${c.args.join(' ')}`;
    expect(calls.some((c) => cmdLine(c) === 'npx archgate init')).toBe(false);
    const huskyIdx = calls.findIndex((c) => cmdLine(c) === 'npx husky');
    expect(huskyIdx).toBeGreaterThanOrEqual(0);
    expect(calls.findIndex((c) => c.args[0] === 'install')).toBeLessThan(huskyIdx);
  });
});

// Interactive and --yes emit the same Actions. The bundle comes from the
// committed assets/core-bundle asset, so the Target gets the real harness ADRs.
describe.each([
  { label: 'interactive (no --yes)', yes: false },
  { label: 'headless (--yes)', yes: true },
])('run — archgate harness ADR bundle · $label', ({ yes }) => {
  const CORE = ['HADR-001-adr-content', 'HCODE-003-comments', 'HDEP-002-version-ranges', 'HTEST-002-test-shape'];

  it('installs the core pack, the manifest and rules.d.ts, and no optional pack by default', async () => {
    await run(FULL, { cwd, exec, yes });

    for (const stem of CORE) {
      expect(has(`.archgate/adrs/${stem}.md`)).toBe(true);
      expect(has(`.archgate/adrs/${stem}.rules.ts`)).toBe(true);
      expect(has(`.archgate/adrs/${stem}.rules.test.ts`)).toBe(true);
    }
    expect(has('.archgate/adrs/HDEP-001-dependency-admission-bar.md')).toBe(true);
    expect(has('.archgate/adrs/HDEP-001-dependency-admission-bar.rules.ts')).toBe(false);
    expect(has('.archgate/rules.d.ts')).toBe(true);
    expect(JSON.parse(read('.archgate/harness-bundle.json')).packs.map((p: { id: string }) => p.id)).toEqual([
      'core',
      'hmod',
    ]);
    expect(readdirSync(join(cwd, '.archgate/adrs')).some((f) => f.startsWith('HMOD-'))).toBe(false);
    expect(calls.some((c) => `${c.command} ${c.args.join(' ')}`.includes('archgate init'))).toBe(false);
  });

  it('registers the core H* domains and the detected base branch in .archgate/config.json', async () => {
    await run(FULL, { cwd, exec, yes });

    expect(JSON.parse(read('.archgate/config.json'))).toEqual({
      domains: { 'harness-adr': 'HADR', 'harness-code': 'HCODE', 'harness-dep': 'HDEP', 'harness-test': 'HTEST' },
      baseBranch: 'origin/main',
    });
  });

  it('links each ADR with paths: into .claude/rules/ as a REAL relative symlink', async () => {
    await run(FULL, { cwd, exec, yes });

    const link = join(cwd, '.claude/rules/hadr-001-adr-content.md');
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(readlinkSync(link)).toBe('../../.archgate/adrs/HADR-001-adr-content.md');
    expect(readFileSync(link, 'utf8')).toBe(read('.archgate/adrs/HADR-001-adr-content.md'));
    const linked = readdirSync(join(cwd, '.claude/rules')).filter((f) => f.endsWith('.md'));
    const scoped = readdirSync(join(cwd, '.archgate/adrs')).filter(
      (f) => f.endsWith('.md') && /^paths: \[/m.test(read(`.archgate/adrs/${f}`)),
    );
    expect(linked.sort()).toEqual(scoped.map((f) => f.toLowerCase()).sort());
  });

  it('seeds Claude settings write-if-absent, and oxfmt skips the tool-owned rules code', async () => {
    await run(FULL, { cwd, exec, yes });

    expect(JSON.parse(read('.claude/settings.local.json')).agent).toBe('archgate:developer');
    expect(JSON.parse(read('.oxfmtrc.json')).ignorePatterns).toContain('.archgate/**/*.ts');
    expect(has('.archgate/lint')).toBe(false);
  });
});

describe('run — archgate optional packs', () => {
  it('installs the HMOD pack and registers its domain when chosen', async () => {
    await run({ ...FULL, archgate: { packs: ['hmod'] } }, { cwd, exec, yes: true });

    expect(has('.archgate/adrs/HMOD-004-pure-classifier.rules.ts')).toBe(true);
    expect(lstatSync(join(cwd, '.claude/rules/hmod-004-pure-classifier.md')).isSymbolicLink()).toBe(true);
    expect(JSON.parse(read('.archgate/config.json')).domains['harness-module']).toBe('HMOD');
  });

  it('refuses an unknown pack before writing anything', async () => {
    await expect(run({ ...FULL, archgate: { packs: ['nope'] } }, { cwd, exec, yes: true })).rejects.toThrow(/nope/);
    expect(has('.archgate')).toBe(false);
  });
});

describe('run — archgate retires dropped harness ADRs', () => {
  const seed = (relative: string, contents = 'x'): void => {
    mkdirSync(join(cwd, relative, '..'), { recursive: true });
    writeFileSync(join(cwd, relative), contents);
  };
  const link = (name: string, target: string): void => {
    mkdirSync(join(cwd, '.claude/rules'), { recursive: true });
    symlinkSync(`../../.archgate/adrs/${target}`, join(cwd, '.claude/rules', name));
  };

  it('deletes a harness ADR the manifest no longer lists, with its link, and keeps user ADRs', async () => {
    seed('.archgate/adrs/HADR-099-dropped.md');
    seed('.archgate/adrs/HADR-099-dropped.rules.ts');
    seed('.archgate/adrs/HADR-099-dropped.rules.test.ts');
    seed('.archgate/adrs/HADR-001-old-slug.md');
    seed('.archgate/adrs/GEN-001-adr.md');
    seed('.archgate/adrs/GEN-001-mine.md', 'user ADR');
    seed('.archgate/adrs/ARCH-002-layers.md', 'user ADR');
    link('hadr-099-dropped.md', 'HADR-099-dropped.md');
    link('arch-002-layers.md', 'ARCH-002-layers.md');

    await run(FULL, { cwd, exec, yes: true });

    for (const gone of [
      'HADR-099-dropped.md',
      'HADR-099-dropped.rules.ts',
      'HADR-099-dropped.rules.test.ts',
      'HADR-001-old-slug.md',
      'GEN-001-adr.md',
    ]) {
      expect(has(`.archgate/adrs/${gone}`)).toBe(false);
    }
    expect(existsSync(join(cwd, '.claude/rules/hadr-099-dropped.md'))).toBe(false);
    expect(lstatSync(join(cwd, '.claude/rules/hadr-099-dropped.md'), { throwIfNoEntry: false })).toBeUndefined();
    expect(read('.archgate/adrs/GEN-001-mine.md')).toBe('user ADR');
    expect(read('.archgate/adrs/ARCH-002-layers.md')).toBe('user ADR');
    expect(lstatSync(join(cwd, '.claude/rules/arch-002-layers.md')).isSymbolicLink()).toBe(true);
    expect(has('.archgate/adrs/HADR-001-adr-content.md')).toBe(true);
  });

  it('only reports the deletion on a dry run', async () => {
    seed('.archgate/adrs/HADR-099-dropped.md');

    await run(FULL, { cwd, exec, yes: true, dryRun: true });

    expect(has('.archgate/adrs/HADR-099-dropped.md')).toBe(true);
  });
});

describe('run — archgate not selected', () => {
  it('writes no .archgate/ or Claude settings', async () => {
    await run({ integrations: ['vitest'], vitest: {} }, { cwd, exec, yes: true });
    expect(has('.archgate')).toBe(false);
    expect(has('.claude/settings.local.json')).toBe(false);
  });
});

describe('run — dry run', () => {
  it('reports the plan but writes nothing and runs no command', async () => {
    const { actions } = await run(FULL, { cwd, exec, dryRun: true, yes: true });
    expect(actions.length).toBeGreaterThan(0);
    // The seed action is gone from the plan itself, not merely unwritten — a
    // dry run previews every writeFile, so this would still be true if the
    // action survived and only the disk write were suppressed.
    expect(actions.some((a) => a.kind === 'writeFile' && a.path === '.typescript-ai-harness.json')).toBe(false);
    expect(has('package.json')).toBe(false);
    expect(has('.oxlintrc.json')).toBe(false);
    expect(has('.archgate/config.json')).toBe(false);
    expect(has('.claude/settings.local.json')).toBe(false); // … and nothing is written to disk
    expect(calls).toHaveLength(0);
  });
});

describe('run — idempotency', () => {
  it('a second run overwrites tool-owned files but leaves package.json unchanged', async () => {
    await run(FULL, { cwd, exec });
    const firstPkg = read('package.json');
    const firstOxlint = read('.oxlintrc.json');

    await run(FULL, { cwd, exec });
    expect(read('package.json')).toBe(firstPkg);
    expect(read('.oxlintrc.json')).toBe(firstOxlint);
  });

  it('preserves user-modified archgate seed files across re-runs (headless, seed-once)', async () => {
    await run(FULL, { cwd, exec, yes: true });
    // The Target project grows its governance workspace after scaffolding.
    const cfg = JSON.stringify({ domains: { security: 'SEC' }, baseBranch: 'origin/develop', custom: 1 }, null, 2);
    const settings = JSON.stringify({ agent: 'my-own-agent' }, null, 2);
    writeFileSync(join(cwd, '.archgate/config.json'), cfg);
    writeFileSync(join(cwd, '.claude/settings.local.json'), settings);
    // A hand-edit to a Tool-owned bundle file, to prove the contrast: the seed
    // is left alone while the bundle IS overwritten on the same re-run.
    writeFileSync(join(cwd, '.archgate/adrs/HADR-001-adr-content.md'), 'CLOBBERED');

    await run(FULL, { cwd, exec, yes: true });
    const merged = JSON.parse(read('.archgate/config.json'));
    expect(merged.domains.security).toBe('SEC'); // a project domain survives the merge
    expect(merged.domains['harness-adr']).toBe('HADR');
    expect(merged.custom).toBe(1);
    expect(read('.claude/settings.local.json')).toBe(settings); // Seeded: write-once
    expect(read('.archgate/adrs/HADR-001-adr-content.md')).not.toBe('CLOBBERED'); // Tool-owned: overwritten
  });
});

describe('run — greenfield foundation', () => {
  const FOUNDATION: Answers = { integrations: [] };
  const detect = async () => ({ ...(await greenfield(cwd)), defaultBranch: 'trunk' });

  it('seeds harness.config.json from detected facts and never overwrites it', async () => {
    await run(FOUNDATION, { cwd, exec, detect });
    expect(JSON.parse(read('harness.config.json')).baseBranch).toBe('trunk');
    writeFileSync(join(cwd, 'harness.config.json'), '{"baseBranch":"mine"}');
    await run(FOUNDATION, { cwd, exec, detect });
    expect(read('harness.config.json')).toBe('{"baseBranch":"mine"}');
  });

  it('writes .npmrc with save-prefix=~ before the first dependency install', async () => {
    let npmrcAtInstall: string | undefined;
    const spy: Exec = async (command, args) => {
      if (command === 'npm' && args[0] === 'install') npmrcAtInstall = read('.npmrc');
    };
    await run(FULL, { cwd, exec: spy, detect });
    expect(npmrcAtInstall).toContain('save-prefix=~');
  });

  it('keeps existing .npmrc lines around the managed block', async () => {
    writeFileSync(join(cwd, '.npmrc'), 'registry=https://example.test/\n');
    await run(FOUNDATION, { cwd, exec, detect });
    expect(read('.npmrc')).toContain('registry=https://example.test/');
    expect(read('.npmrc')).toContain('save-prefix=~');
  });

  it('writes engines.node and an .nvmrc', async () => {
    await run(FOUNDATION, { cwd, exec, detect });
    expect(JSON.parse(read('package.json')).engines.node).toBe('>=24 <25 || >=26');
    expect(read('.nvmrc')).toBe('24\n');
  });

  it('generates npm scripts without POSIX shell code', async () => {
    await run(FULL, { cwd, exec, detect });
    const posix = /\$|`|;|\|\||[^|]\|[^|]|[<>]|^\s*[A-Z_]+=|\b(rm|cp|mv|cat|export|sh|bash|test)\b/;
    for (const [name, script] of Object.entries(readPkg().scripts)) {
      expect(script, `script ${name}`).not.toMatch(posix);
    }
  });

  it('stops a brownfield Target before writing anything, even with a full selection', async () => {
    mkdirSync(join(cwd, '.archgate'));
    await expect(run(FULL, { cwd, exec, detect: realDetect })).rejects.toThrow(/update skill/);
    expect(has('package.json')).toBe(false);
    expect(calls).toEqual([]);
  });
});
