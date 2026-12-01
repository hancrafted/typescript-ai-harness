import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { lockIsStale, processIsAlive, withLock, type Holder, type LockOptions, type LockPorts } from './lock';
import { testLockPath, waitingLine } from './test-lock';

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'harness-lock-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

interface Clock {
  at: number;
  slept: number[];
}

const timing = {
  pollMilliseconds: 1_000,
  timeoutMilliseconds: 5_000,
  heartbeatMilliseconds: 60_000,
  staleMilliseconds: 30_000,
};

function options(clock: Clock, alive: (pid: number) => boolean, waits: (Holder | null)[] = []): LockOptions {
  const ports: LockPorts = {
    isAlive: alive,
    now: () => clock.at,
    sleep: async (milliseconds) => {
      clock.slept.push(milliseconds);
      clock.at += milliseconds;
    },
  };
  return { timing, ports, branch: 'feature', onWait: (holder) => waits.push(holder) };
}

function plantLock(lock: string, holder: Partial<Holder>, touchedAt: number): void {
  mkdirSync(lock, { recursive: true });
  const file = path.join(lock, 'owner.json');
  writeFileSync(file, JSON.stringify({ pid: 999_999, branch: 'other', since: 'then', token: 't', ...holder }));
  const touched = new Date(touchedAt);
  utimesSync(file, touched, touched);
}

describe('success cases', () => {
  describe('withLock', () => {
    it('waits for a live holder, names it once, and times out with its description', async () => {
      // ARRANGE
      const lock = path.join(dir, 'test.lock');
      const clock: Clock = { at: 1_000_000, slept: [] };
      plantLock(lock, { pid: 4242, branch: 'agent-1' }, clock.at);
      // ACT
      const waits: (Holder | null)[] = [];
      // ASSERT
      await expect(
        withLock(
          lock,
          options(clock, () => true, waits),
          async () => 'never',
        ),
      ).rejects.toThrow(/timed out after 5 s waiting for the lock.*pid 4242 on agent-1/);
      expect(waits).toHaveLength(1);
      expect(waits[0]?.pid).toBe(4242);
      expect(clock.slept.length).toBeGreaterThan(1);
    });

    it('takes over a lock whose holder process is gone', async () => {
      // ARRANGE
      const lock = path.join(dir, 'test.lock');
      const clock: Clock = { at: 1_000_000, slept: [] };
      plantLock(lock, { pid: 4242 }, clock.at);
      // ACT
      const result = await withLock(
        lock,
        options(clock, () => false),
        async () => 'taken over',
      );
      // ASSERT
      expect(result).toBe('taken over');
      expect(clock.slept).toEqual([]);
    });

    it('takes over a lock whose holder stopped touching its owner file', async () => {
      // ARRANGE
      const lock = path.join(dir, 'test.lock');
      const clock: Clock = { at: 1_000_000, slept: [] };
      // ACT
      plantLock(lock, { pid: 4242 }, clock.at - 31_000);
      // ASSERT
      expect(
        await withLock(
          lock,
          options(clock, () => true),
          async () => 'ok',
        ),
      ).toBe('ok');
    });

    it('serialises two holders in one process', async () => {
      // ARRANGE
      const lock = path.join(dir, 'test.lock');
      const events: string[] = [];
      let at = 1_000_000;
      const ports: LockPorts = {
        isAlive: () => true,
        now: () => at,
        sleep: async (milliseconds) => {
          at += milliseconds;
          await new Promise((resolve) => setImmediate(resolve));
        },
      };
      const make = (name: string) =>
        withLock(lock, { timing: { ...timing, timeoutMilliseconds: 600_000 }, ports, branch: name }, async () => {
          events.push(`${name} start`);
          await new Promise((resolve) => setTimeout(resolve, 20));
          events.push(`${name} end`);
        });
      // ACT
      await Promise.all([make('a'), make('b')]);
      // ASSERT
      expect(events[0]?.endsWith('start')).toBe(true);
      expect(events[1]).toBe(events[0]?.replace('start', 'end'));
    });
  });

  describe('processIsAlive', () => {
    it('knows this process is alive and a vanished pid is not', () => {
      // ARRANGE
      // ACT
      const actual = processIsAlive(process.pid);
      // ASSERT
      expect(actual).toBe(true);
      expect(processIsAlive(2 ** 22 + 12_345)).toBe(false);
    });
  });

  describe('test lock location and message', () => {
    it('lives in the git common directory so all worktrees share it', () => {
      // ARRANGE
      // ACT
      const actual = testLockPath('/p', '/p/.git');
      // ASSERT
      expect(actual).toBe(path.join('/p/.git', 'harness-locks', 'test.lock'));
    });

    it('falls back to the temp directory outside git, one folder per project', () => {
      // ARRANGE
      // ACT
      const a = testLockPath('/a', null);
      // ASSERT
      expect(a.startsWith(tmpdir())).toBe(true);
      expect(a).not.toBe(testLockPath('/b', null));
    });

    it('says whom it waits for', () => {
      // ARRANGE
      // ACT
      const holder: Holder = { pid: 7, branch: 'agent-2', since: '2026-01-01T00:00:00.000Z', token: 't' };
      // ASSERT
      expect(waitingLine(holder, Date.parse('2026-01-01T00:01:05.000Z'))).toBe(
        'test lock: waiting for agent-2 (pid 7, holding for 1 min 5 s) to finish its tests',
      );
      expect(waitingLine(null, 0)).toContain('another test run');
      expect(waitingLine(null, 0, 'mutation')).toBe('mutation lock: waiting for another mutation run to finish');
    });
  });
});

describe('failure cases', () => {
  describe('withLock', () => {
    it('releases the lock when the work throws', async () => {
      // ARRANGE
      const lock = path.join(dir, 'test.lock');
      // ACT
      const clock = { at: 1_000_000, slept: [] };
      // ASSERT
      await expect(
        withLock(
          lock,
          options(clock, () => true),
          async () => Promise.reject(new Error('x')),
        ),
      ).rejects.toThrow('x');
      expect(readdirSync(dir)).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('withLock', () => {
    it('runs the work and leaves no lock behind', async () => {
      // ARRANGE
      const lock = path.join(dir, 'locks', 'test.lock');
      const clock = { at: 1_000_000, slept: [] };
      // ACT
      const result = await withLock(
        lock,
        options(clock, () => true),
        async () => 'done',
      );
      // ASSERT
      expect(result).toBe('done');
      expect(readdirSync(path.join(dir, 'locks'))).toEqual([]);
    });
  });

  describe('lockIsStale', () => {
    it('treats a fresh lock folder without an owner file as being created, an old one as abandoned', () => {
      // ARRANGE
      const lock = path.join(dir, 'half.lock');
      mkdirSync(lock);
      const now = statSync(lock).mtimeMs;
      // ACT
      const ports = { isAlive: () => true, now: () => now, sleep: async () => undefined };
      // ASSERT
      expect(lockIsStale(lock, ports, timing)).toBe(false);
      expect(lockIsStale(lock, { ...ports, now: () => now + 60_000 }, timing)).toBe(true);
    });
  });
});
