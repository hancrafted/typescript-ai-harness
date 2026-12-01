import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { registry } from '../src/integrations/registry';
import { run } from '../src/run';
import type { Exec } from '../src/types';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const ARCHGATE = join(REPO, 'node_modules', '.bin', 'archgate');
const CORE_LINKS = ['hadr-003-adr-body-shape.md'];

const NEGATIVE_CONTROL_ADR = `---
type: adr
id: SMK-001
title: "Apply-smoke negative control"
domain: general
rules: false
---

# Apply-smoke negative control

## Context

Planted by the apply smoke to prove HADR-003 governs a foreign Target. Deliberately
missing its \`## References\` section.

## Decision

### 1. Anchor

1. This ADR exists to be rejected.

## Do's and Don'ts

### Do's

1. **DO** expect \`archgate check\` to fail while this file is present.

### Don'ts

1. **DON'T** add the missing section — that is the whole assertion.

## Consequences

None; the file is deleted with the temp Target.

## Compliance and Enforcement

\`adr-required-sections\`, at error tier.
`;

const exec: Exec = async (command, args, { cwd }) => {
  if (command !== 'git') return;
  const result = spawnSync(command, args, { cwd, stdio: 'ignore' });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')} exited with ${result.status ?? 'a signal'}`);
};

function fail(message: string): never {
  console.error(`✗ smoke-apply: ${message}`);
  process.exit(1);
}

function seedForeignTarget(cwd: string): void {
  const pkg = { name: 'harness-apply-smoke-target', version: '0.0.0', private: true };
  writeFileSync(join(cwd, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
}

function assertMaterialised(cwd: string): void {
  if (!existsSync(join(cwd, '.git'))) fail('CLI did not initialise a git repository in a non-git Target');
  for (const link of CORE_LINKS) {
    const path = join(cwd, '.claude/rules', link);
    if (!existsSync(path) || !lstatSync(path).isSymbolicLink()) fail(`missing runtime symlink .claude/rules/${link}`);
  }
}

function assertArchgateClean(cwd: string): void {
  const check = spawnSync(ARCHGATE, ['check'], { cwd, encoding: 'utf8' });
  if (check.status !== 0) {
    fail(
      `archgate check failed in a fresh foreign Target — the shipped bug (exit ${check.status ?? 'signal'}):\n` +
        `${check.stdout}\n${check.stderr}`,
    );
  }
}

function seedNonConformant(cwd: string): void {
  writeFileSync(join(cwd, '.archgate/adrs/SMK-001-negative-control.md'), NEGATIVE_CONTROL_ADR);
}

function assertArchgateFails(cwd: string): void {
  const check = spawnSync(ARCHGATE, ['check'], { cwd, encoding: 'utf8' });
  if (check.status === 0) {
    fail(
      'archgate check passed on a foreign Target carrying an ADR with no `## References` section — ' +
        "either HADR-003 is silently disabled (issue #71), or the planted ADR failed archgate's " +
        'schema and dropped out into the advisory `unparsedAdrs`, which leaves a bare `check` at ' +
        'exit 0. Re-run with `--strict` to tell the two apart.',
    );
  }
}

async function main(): Promise<void> {
  const cwd = mkdtempSync(join(tmpdir(), 'harness-apply-smoke-'));
  try {
    seedForeignTarget(cwd);
    await run({ integrations: registry.map((integration) => integration.id) }, { cwd, exec, yes: true });
    assertMaterialised(cwd);
    assertArchgateClean(cwd);
    seedNonConformant(cwd);
    assertArchgateFails(cwd);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
  console.log(
    '✓ smoke-apply: fresh non-git foreign Target — git inited, ADRs symlinked, archgate check clean, ' +
      'and HADR-003 rejects an ADR missing a mandatory section (live on a foreign Target).',
  );
}

await main();
