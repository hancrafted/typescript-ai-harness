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

describe('success cases', () => {
  describe('idleFraction', () => {
    it('is the idle share of the time all cores spent between two samples', () => {
      // ARRANGE
      // ACT
      const before = [{ idle: 0, busy: 0 }];
      // ASSERT
      expect(idleFraction(before, [{ idle: 25, busy: 75 }])).toBe(0.25);
    });

    it('counts an idle machine when no time passed', () => {
      // ARRANGE
      // ACT
      const actual = idleFraction([{ idle: 5, busy: 5 }], [{ idle: 5, busy: 5 }]);
      // ASSERT
      expect(actual).toBe(1);
    });
  });

  describe('loadFromIdle', () => {
    it('adapts workers and timeout to a busy machine', () => {
      // ARRANGE
      const idle = loadFromIdle(10, 1);
      // ACT
      const busy = loadFromIdle(10, 0.2);
      // ASSERT
      expect(idle.workers).toBeGreaterThan(busy.workers);
      expect(busy.testTimeout).toBeGreaterThan(idle.testTimeout);
    });
  });

  describe('testArgs', () => {
    it('passes the workers and the timeout to vitest', () => {
      // ARRANGE
      // ACT
      const actual = testArgs({ workers: 3, loadFactor: 1, testTimeout: 7_000 });
      // ASSERT
      expect(actual).toEqual(['--maxWorkers=3', '--testTimeout=7000']);
    });

    it('adds the JSON report for the budget', () => {
      // ARRANGE
      // ACT
      const actual = testArgs(ciLoad(4), 'r.json');
      // ASSERT
      expect(actual).toContain('--outputFile.json=r.json');
    });
  });
});

describe('failure cases', () => {
  describe('timeoutFor', () => {
    it('grows with the load and stops at the cap', () => {
      // ARRANGE
      // ACT
      const actual = timeoutFor(3);
      // ASSERT
      expect(actual).toBe(10_000);
      expect(timeoutFor(1_000)).toBe(20_000);
    });
  });
});

describe('edge cases', () => {
  describe('workersFor', () => {
    it('uses the free cores, at least two, and leaves one core to the machine', () => {
      // ARRANGE
      // ACT
      const actual = workersFor(10, 7.9);
      // ASSERT
      expect(actual).toBe(7);
      expect(workersFor(10, 0.2)).toBe(2);
      expect(workersFor(4, 4)).toBe(3);
    });

    it('never goes below one worker on a machine with one or two cores', () => {
      // ARRANGE
      // ACT
      const actual = workersFor(2, 2);
      // ASSERT
      expect(actual).toBe(1);
      expect(workersFor(1, 1)).toBe(1);
    });
  });

  describe('timeoutFor', () => {
    it('keeps the idle timeout up to the dead band', () => {
      // ARRANGE
      // ACT
      const actual = timeoutFor(1);
      // ASSERT
      expect(actual).toBe(IDLE_TIMEOUT_MILLISECONDS);
      expect(timeoutFor(1.5)).toBe(IDLE_TIMEOUT_MILLISECONDS);
    });
  });

  describe('loadFromIdle', () => {
    it('keeps the load factor finite on a saturated machine', () => {
      // ARRANGE
      // ACT
      const actual = Number.isFinite(loadFromIdle(8, 0).loadFactor);
      // ASSERT
      expect(actual).toBe(true);
    });
  });
});
