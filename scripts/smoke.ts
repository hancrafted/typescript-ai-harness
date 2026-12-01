import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.mjs');

interface BinResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

function fail(message: string): never {
  console.error(`✗ boot-smoke: ${message}`);
  process.exit(1);
}

function runBin(cwd: string): BinResult {
  const result = spawnSync(BIN, ['--dry-run', '--yes'], { cwd, encoding: 'utf8', timeout: 30_000 });
  if (result.error) {
    const missing = (result.error as NodeJS.ErrnoException).code === 'ENOENT';
    fail(`could not run ${BIN} — ${result.error.message}${missing ? ' (did you run `npm run build`?)' : ''}`);
  }
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}

function assertClean(result: BinResult, cwd: string): void {
  if (result.status !== 0) fail(`built bin exited with ${result.status ?? 'a signal'}\n${result.stderr}`);
  if (!result.stdout.includes('Planned changes (dry run)')) fail('built bin printed no dry-run plan preview');
  if (!result.stdout.includes('Dry run — nothing was changed.'))
    fail('built bin did not reach the dry-run-only outro (did it apply?)');
  const leftover = readdirSync(cwd);
  if (leftover.length > 0) fail(`--dry-run mutated the working dir: ${leftover.join(', ')}`);
}

function main(): void {
  const cwd = mkdtempSync(join(tmpdir(), 'harness-smoke-'));
  try {
    assertClean(runBin(cwd), cwd);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
  console.log('✓ boot-smoke: built bin booted, printed a coherent dry-run plan, and mutated nothing.');
}

main();
