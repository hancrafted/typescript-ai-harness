import { describe, expect, it } from 'vitest';

import { ciLoad } from './load';
import { runPlan, type Capabilities, type Exec, type SchedulerPorts } from './scheduler';
import type { Plan, Step, StepRun } from './types';

const step = (name: string, extra: Partial<Step> = {}): Step => ({
  name,
  command: name,
  args: [],
  lane: 'code',
  ...extra,
});

const pass: StepRun = { code: 0, output: '', milliseconds: 100 };

interface Harness {
  ports: SchedulerPorts;
  events: string[];
  printed: string[];
}

function harness(overrides: { exec?: Exec; has?: Capabilities['has'] } = {}): Harness {
  const events: string[] = [];
  const printed: string[] = [];
  const ports: SchedulerPorts = {
    exec:
      overrides.exec ??
      (async (s, load) => {
        events.push(`run ${s.name}${load ? ` workers=${load.workers}` : ''}`);
        return pass;
      }),
    capabilities: { has: overrides.has ?? (() => true) },
    hold: async (fn) => {
      events.push('lock taken');
      await fn();
      events.push('lock released');
    },
    sampleLoad: async () => {
      events.push('sampled');
      return { ...ciLoad(5), workers: 4 };
    },
    print: (text) => printed.push(text),
    root: '/project',
    testBudgetMilliseconds: 3_000,
  };
  return { ports, events, printed };
}

const testStep = (name: string, suite: 'fast' | 'slow' = 'fast'): Step =>
  step(name, { testLock: true, test: { suite } });

describe('success cases', () => {
  describe('runPlan', () => {
    it('runs the phases in order and prints PASS', async () => {
      // ARRANGE
      const { ports, events, printed } = harness();
      // ACT
      const plan: Plan = { label: 'verify', preflight: false, phases: [[step('a'), step('b')], [step('c')]] };
      // ASSERT
      expect(await runPlan(plan, ports)).toBe(true);
      expect(events.indexOf('run c')).toBeGreaterThan(events.indexOf('run b'));
      expect(printed.at(-1)).toBe('✔ verify: PASS');
    });

    it('skips a Step whose requirement the Target does not meet, and names why', async () => {
      // ARRANGE
      const { ports, events, printed } = harness({ has: (requirement) => !('script' in requirement) });
      // ACT
      const plan: Plan = {
        label: 'p',
        preflight: false,
        phases: [[step('knip', { requires: { script: 'knip' } }), step('lint')]],
      };
      // ASSERT
      expect(await runPlan(plan, ports)).toBe(true);
      expect(events).toEqual(['run lint']);
      expect(printed).toContain('○ knip skipped (no "knip" script in package.json)');
    });
  });

  describe('showOutput', () => {
    const report: Exec = async () => ({ code: 0, output: 'Score 80%\npending 12\n', milliseconds: 0 });

    it('prints the output of a passing Step that asks for it', async () => {
      // ARRANGE
      const { ports, printed } = harness({ exec: report });
      // ACT
      await runPlan({ label: 'p', preflight: false, phases: [[step('mutation', { showOutput: true })]] }, ports);
      // ASSERT
      expect(printed.join('\n')).toContain('✔ mutation (0.0s)\nScore 80%\npending 12');
    });
  });

  describe('test lock', () => {
    it('is taken once for all test Steps and released after the last one', async () => {
      // ARRANGE
      const { ports, events } = harness();
      const plan: Plan = {
        label: 'p',
        preflight: false,
        phases: [[step('lint'), testStep('test')], [testStep('slow', 'slow')]],
      };
      // ACT
      await runPlan(plan, ports);
      // ASSERT
      expect(events.filter((event) => event === 'lock taken')).toHaveLength(1);
      expect(events.indexOf('lock released')).toBeGreaterThan(events.indexOf('run slow workers=4'));
      expect(events.indexOf('lock released')).toBe(events.length - 1);
    });

    it('is released as soon as the last runnable test Step ends, when a later locked Step is skipped', async () => {
      // ARRANGE
      const { ports, events } = harness({ has: (requirement) => !('script' in requirement) });
      const mutation = { ...testStep('mutation'), requires: { script: 'test:mutation' } };
      // ACT
      await runPlan({ label: 'p', preflight: false, phases: [[testStep('test')], [mutation]] }, ports);
      // ASSERT
      expect(events).toEqual(['lock taken', 'sampled', 'run test workers=4', 'lock released']);
    });

    it('samples the load after the lock is taken and hands it to the test Step', async () => {
      // ARRANGE
      const { ports, events } = harness();
      // ACT
      await runPlan({ label: 'p', preflight: false, phases: [[testStep('test')]] }, ports);
      // ASSERT
      expect(events.slice(0, 3)).toEqual(['lock taken', 'sampled', 'run test workers=4']);
    });
  });

  describe('test budget', () => {
    const report = {
      testResults: [{ name: '/project/src/a.test.ts', assertionResults: [{ fullName: 'slow one', duration: 4_000 }] }],
    };

    it('does not judge the slow suite by the fast budget', async () => {
      // ARRANGE
      const { ports, printed } = harness({ exec: async () => ({ ...pass, report }) });
      // ACT
      await runPlan({ label: 'p', preflight: false, phases: [[testStep('slow', 'slow')]] }, ports);
      // ASSERT
      expect(printed.join('\n')).not.toContain('budget');
    });
  });
});

describe('failure cases', () => {
  describe('runPlan', () => {
    it('stops after a failed phase, names the failed Step and prints its output', async () => {
      // ARRANGE
      const exec: Exec = async (s) => ({
        code: s.name === 'b' ? 1 : 0,
        output: s.name === 'b' ? 'boom\n' : '',
        milliseconds: 0,
      });
      const { ports, printed } = harness({ exec });
      // ACT
      const plan: Plan = { label: 'verify', preflight: false, phases: [[step('a'), step('b')], [step('c')]] };
      // ASSERT
      expect(await runPlan(plan, ports)).toBe(false);
      expect(printed.some((line) => line.startsWith('✖ b') && line.includes('boom'))).toBe(true);
      expect(printed.at(-1)).toBe('✖ verify: FAIL in b');
      expect(printed.join('\n')).not.toContain('✔ c');
    });

    it('turns a throwing executor into a failed Step', async () => {
      // ARRANGE
      const { ports, printed } = harness({ exec: async () => Promise.reject(new Error('spawn failed')) });
      // ACT
      const plan: Plan = { label: 'p', preflight: false, phases: [[step('a')]] };
      // ASSERT
      expect(await runPlan(plan, ports)).toBe(false);
      expect(printed.join('\n')).toContain('spawn failed');
    });
  });

  describe('test lock', () => {
    it('fails a test Step when the lock cannot be taken, and still reports the Plan', async () => {
      // ARRANGE
      const { ports, printed } = harness();
      ports.hold = async () => Promise.reject(new Error('timed out waiting for the lock'));
      // ACT
      const plan: Plan = { label: 'p', preflight: false, phases: [[testStep('test')]] };
      // ASSERT
      expect(await runPlan(plan, ports)).toBe(false);
      expect(printed.join('\n')).toContain('timed out waiting for the lock');
    });
  });

  describe('test budget', () => {
    const report = {
      testResults: [{ name: '/project/src/a.test.ts', assertionResults: [{ fullName: 'slow one', duration: 4_000 }] }],
    };

    it('fails the plan and names a fast test over the budget', async () => {
      // ARRANGE
      // ACT
      const { ports, printed } = harness({ exec: async () => ({ ...pass, report }) });
      // ASSERT
      expect(await runPlan({ label: 'p', preflight: false, phases: [[testStep('test')]] }, ports)).toBe(false);
      expect(printed.join('\n')).toContain('1 fast test ran past the 3 s budget');
      expect(printed.join('\n')).toContain('src/a.test.ts > slow one');
    });
  });
});

describe('edge cases', () => {
  describe('showOutput', () => {
    const report: Exec = async () => ({ code: 0, output: 'Score 80%\npending 12\n', milliseconds: 0 });

    it('keeps the output of other passing Steps quiet', async () => {
      // ARRANGE
      const { ports, printed } = harness({ exec: report });
      // ACT
      await runPlan({ label: 'p', preflight: false, phases: [[step('lint')]] }, ports);
      // ASSERT
      expect(printed.join('\n')).not.toContain('Score 80%');
    });
  });

  describe('test lock', () => {
    it('is not taken by a Plan without test Steps', async () => {
      // ARRANGE
      const { ports, events } = harness();
      // ACT
      await runPlan({ label: 'p', preflight: false, phases: [[step('lint')]] }, ports);
      // ASSERT
      expect(events).toEqual(['run lint']);
    });
  });
});
