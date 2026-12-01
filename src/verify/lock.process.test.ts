import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const TEST_LOCK = pathToFileURL(path.join(import.meta.dirname, 'test-lock.ts')).href;

const WORKER = `
import { appendFileSync } from 'node:fs';
import { withTestLock } from ${JSON.stringify(TEST_LOCK)};
const [lock, log, mode] = process.argv.slice(1);
const timing = { pollMilliseconds: 25, timeoutMilliseconds: 60000, heartbeatMilliseconds: 1000, staleMilliseconds: 30000 };
await withTestLock({ lock, branch: 'worker', timing, log: () => undefined }, async () => {
  appendFileSync(log, process.pid + ' start\\n');
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (mode === 'fail') throw new Error('worker failed');
  appendFileSync(log, process.pid + ' end\\n');
});
`;

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'harness-lock-process-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

function worker(lock: string, log: string, mode = 'ok'): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', WORKER, lock, log, mode], {
      cwd: path.join(import.meta.dirname, '..', '..'),
      stdio: 'inherit',
    });
    child.on('error', reject);
    child.on('close', (code) => resolve(code ?? 1));
  });
}

describe('success cases', () => {
  describe('test lock across processes', () => {
    it('serialises concurrent test runs: no run starts before the previous one ended', async () => {
      // ARRANGE
      const lock = path.join(dir, 'locks', 'test.lock');
      const log = path.join(dir, 'log.txt');
      // ACT
      const codes = await Promise.all([worker(lock, log), worker(lock, log), worker(lock, log)]);
      // ASSERT
      const lines = readFileSync(log, 'utf8').trim().split('\n');
      expect(codes).toEqual([0, 0, 0]);
      expect(lines).toHaveLength(6);
      for (let index = 0; index < lines.length; index += 2) {
        const [pid, event] = (lines[index] ?? '').split(' ');
        expect(event).toBe('start');
        expect(lines[index + 1]).toBe(`${pid} end`);
      }
    }, 60_000);
  });
});

describe('failure cases', () => {
  describe('test lock across processes', () => {
    it('is released by a run that fails, so the next run still gets the lock', async () => {
      // ARRANGE
      const lock = path.join(dir, 'locks', 'test.lock');
      const log = path.join(dir, 'log.txt');
      // ACT
      const failed = await worker(lock, log, 'fail');
      const next = await worker(lock, log);
      // ASSERT
      expect(failed).not.toBe(0);
      expect(next).toBe(0);
    }, 60_000);
  });
});

describe('edge cases', () => {
  describe('test lock across processes', () => {
    it('lets a single run start and end at once, with no other run waiting', async () => {
      // ARRANGE
      const lock = path.join(dir, 'locks', 'test.lock');
      const log = path.join(dir, 'log.txt');
      // ACT
      const code = await worker(lock, log);
      // ASSERT
      const events = readFileSync(log, 'utf8')
        .trim()
        .split('\n')
        .map((line) => line.split(' ')[1]);
      expect(code).toBe(0);
      expect(events).toEqual(['start', 'end']);
    }, 60_000);
  });
});
