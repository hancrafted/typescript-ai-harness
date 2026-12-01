import { describe, expect, it } from 'vitest';

import {
  ciLoad,
  IDLE_TIMEOUT_MILLISECONDS,
  idleFraction,
  loadFromIdle,
  testArgs,
  timeoutFor,
  workersFor,
} from './load';

describe('workersFor', () => {
  it('uses the free cores, at least two, and leaves one core to the machine', () => {
    expect(workersFor(10, 7.9)).toBe(7);
    expect(workersFor(10, 0.2)).toBe(2);
    expect(workersFor(4, 4)).toBe(3);
  });

  it('never goes below one worker on a machine with one or two cores', () => {
    expect(workersFor(2, 2)).toBe(1);
    expect(workersFor(1, 1)).toBe(1);
  });
});

describe('idleFraction', () => {
  it('is the idle share of the time all cores spent between two samples', () => {
    const before = [{ idle: 0, busy: 0 }];
    expect(idleFraction(before, [{ idle: 25, busy: 75 }])).toBe(0.25);
  });

  it('counts an idle machine when no time passed', () => {
    expect(idleFraction([{ idle: 5, busy: 5 }], [{ idle: 5, busy: 5 }])).toBe(1);
  });
});

describe('timeoutFor', () => {
  it('keeps the idle timeout up to the dead band', () => {
    expect(timeoutFor(1)).toBe(IDLE_TIMEOUT_MILLISECONDS);
    expect(timeoutFor(1.5)).toBe(IDLE_TIMEOUT_MILLISECONDS);
  });

  it('grows with the load and stops at the cap', () => {
    expect(timeoutFor(3)).toBe(10_000);
    expect(timeoutFor(1_000)).toBe(20_000);
  });
});

describe('loadFromIdle', () => {
  it('adapts workers and timeout to a busy machine', () => {
    const idle = loadFromIdle(10, 1);
    const busy = loadFromIdle(10, 0.2);
    expect(idle.workers).toBeGreaterThan(busy.workers);
    expect(busy.testTimeout).toBeGreaterThan(idle.testTimeout);
  });

  it('keeps the load factor finite on a saturated machine', () => {
    expect(Number.isFinite(loadFromIdle(8, 0).loadFactor)).toBe(true);
  });
});

describe('testArgs', () => {
  it('passes the workers and the timeout to vitest', () => {
    expect(testArgs({ workers: 3, loadFactor: 1, testTimeout: 7_000 })).toEqual([
      '--maxWorkers=3',
      '--testTimeout=7000',
    ]);
  });

  it('adds the JSON report for the budget', () => {
    expect(testArgs(ciLoad(4), 'r.json')).toContain('--outputFile.json=r.json');
  });
});
