// Greenfield fixture e2e (proof seam of epic #92): generate the harness into a
// fresh project through the CLI's own `run()` with the real exec (real
// `npm install`, real git, real husky), then run the Target's own `verify`
// script. It is the only check that proves the generated output works on the
// host OS, so CI runs it on Ubuntu and Windows per PR and on macOS nightly.
// Repo-local release tooling — never shipped into Target projects.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { realExec } from '../src/exec';
import { registry } from '../src/integrations/registry';
import { run } from '../src/run';

const FIXTURE_FILES: Record<string, string> = {
  'package.json': `${JSON.stringify({ name: 'greenfield-fixture', version: '0.0.0', private: true, type: 'module' }, null, 2)}\n`,
  'src/greet.ts': 'export const greet = (name: string): string => `Hello, ${name}`;\n',
  // The fixture test follows HTEST-002 (three blocks, marked bodies), so the
  // harness ADRs pass `archgate check` with zero findings.
  'src/greet.test.ts': [
    "import { describe, expect, it } from 'vitest';",
    '',
    "import { greet } from './greet';",
    '',
    ...['success cases', 'failure cases', 'edge cases'].flatMap((block) => [
      `describe('${block}', () => {`,
      "  it('greets by name', () => {",
      '    // ARRANGE',
      "    const name = 'you';",
      '    // ACT',
      '    const greeting = greet(name);',
      '    // ASSERT',
      "    expect(greeting).toBe('Hello, you');",
      '  });',
      '});',
      '',
    ]),
  ].join('\n'),
};

function seedFixture(cwd: string): void {
  for (const [path, contents] of Object.entries(FIXTURE_FILES)) {
    mkdirSync(join(cwd, path, '..'), { recursive: true });
    writeFileSync(join(cwd, path), contents);
  }
}

function assertToolchain(cwd: string): void {
  const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as {
    devDependencies: Record<string, string>;
  };
  for (const name of ['archgate', 'typescript', 'oxlint', 'oxlint-tsgolint', 'oxfmt', 'vitest', 'knip', 'fallow']) {
    const range = pkg.devDependencies[name];
    if (!range?.startsWith('~'))
      throw new Error(`${name} was saved as "${range}", expected a ~ range (.npmrc save-prefix)`);
  }
  if (!pkg.devDependencies.typescript?.startsWith('~7.'))
    throw new Error(
      `expected TypeScript 7 in a fixture without API-dependent tools, got ${pkg.devDependencies.typescript}`,
    );
}

function assertSkills(cwd: string): void {
  const pkg = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as {
    devDependencies: Record<string, string>;
  };
  if (!pkg.devDependencies.yaml) throw new Error('yaml is not a devDependency (drive needs it)');
  const expected = ['.agents/skills/drive/SKILL.md', '.agents/skills/commit/SKILL.md', 'docs/drive/binding.yml'];
  for (const path of [...expected, '.husky/commit-msg', '.husky/pre-commit']) {
    if (!existsSync(join(cwd, path))) throw new Error(`skills: ${path} is missing`);
  }
  const gitignore = readFileSync(join(cwd, '.gitignore'), 'utf8');
  if (!gitignore.includes('.worktrees/') || !gitignore.includes('.scratch/'))
    throw new Error('skills: .gitignore lacks local folders');
}

// drive's setup merges its SubagentStart/Stop hooks into .claude/settings.json AFTER the CLI's
// own merge, so both halves must be present at the end.
interface ClaudeSettings {
  agent: string;
  autoMemoryEnabled: boolean;
  enabledPlugins: Record<string, boolean>;
  permissions: { allow: string[]; deny: string[] };
  hooks?: Record<string, unknown[]>;
}

function failedClaudeChecks(s: ClaudeSettings): string[] {
  const checks: [string, boolean][] = [
    ['agent is archgate:developer', s.agent === 'archgate:developer'],
    ['autoMemoryEnabled is false', s.autoMemoryEnabled === false],
    ['archgate plugin enabled', s.enabledPlugins['archgate@archgate'] === true],
    ['verify allowlisted', s.permissions.allow.includes('Bash(npm run verify*)')],
    ['.env read denied', s.permissions.deny.includes('Read(./.env)')],
    ['drive SubagentStart hook kept', Array.isArray(s.hooks?.SubagentStart)],
    ['drive SubagentStop hook kept', Array.isArray(s.hooks?.SubagentStop)],
  ];
  return checks.filter(([, ok]) => !ok).map(([name]) => name);
}

function assertClaudeSettings(cwd: string): void {
  if (existsSync(join(cwd, '.claude/settings.local.json')))
    throw new Error('claude-settings: settings.local.json written');
  const settings = JSON.parse(readFileSync(join(cwd, '.claude/settings.json'), 'utf8')) as ClaudeSettings;
  const failed = failedClaudeChecks(settings);
  if (failed.length) throw new Error(`claude-settings: not satisfied: ${failed.join(', ')}`);
}

async function main(): Promise<void> {
  // Resolve the 8.3 short name Windows gives the temp dir (RUNNER~1): drive compares paths and would call the skill "outside this repo".
  const cwd = realpathSync.native(mkdtempSync(join(tmpdir(), 'harness-e2e-')));
  try {
    seedFixture(cwd);
    await realExec('git', ['init', '--quiet'], { cwd });
    const log = (message: string): void => console.log(message);
    // No tracker port: the fixture has no GitHub remote, so the label commands are printed, never run.
    const { notices } = await run({ integrations: registry.map((i) => i.id) }, { cwd, exec: realExec, yes: true, log });
    for (const notice of notices) console.log(`notice ${notice}`);
    assertToolchain(cwd);
    assertSkills(cwd);
    assertClaudeSettings(cwd);
    await realExec('npm', ['run', 'verify'], { cwd });
    console.log('✓ e2e: greenfield fixture generated, installed and verified');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  console.error(`✗ e2e: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
