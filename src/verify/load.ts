export interface CpuTimes {
  idle: number;
  busy: number;
}

/** Workers for a suite: the free cores, at least two, never all cores (the machine stays usable). */
export function workersFor(cores: number, freeCores: number): number {
  return Math.max(Math.min(Math.max(Math.floor(freeCores), 2), cores - 1), 1);
}

/** Fraction of CPU time spent idle between two samples of every core. */
export function idleFraction(before: readonly CpuTimes[], after: readonly CpuTimes[]): number {
  let idle = 0;
  let total = 0;
  after.forEach((now, index) => {
    const then = before[index] ?? { idle: 0, busy: 0 };
    const idleDelta = now.idle - then.idle;
    idle += idleDelta;
    total += idleDelta + (now.busy - then.busy);
  });
  return total > 0 ? idle / total : 1;
}

export const IDLE_TIMEOUT_MILLISECONDS = 5_000;
const MAX_TIMEOUT_MILLISECONDS = 20_000;
const IDLE_DEADBAND = 1.5;
const IDLE_FLOOR = 0.01;

/** Test timeout that grows with the load factor, so a busy machine does not turn slow into broken. */
export function timeoutFor(loadFactor: number): number {
  const scaled = Math.round(IDLE_TIMEOUT_MILLISECONDS * Math.max(loadFactor / IDLE_DEADBAND, 1));
  return Math.min(scaled, MAX_TIMEOUT_MILLISECONDS);
}

export interface Load {
  workers: number;
  loadFactor: number;
  testTimeout: number;
}

export function loadFromIdle(cores: number, idle: number): Load {
  const loadFactor = 1 / Math.max(idle, IDLE_FLOOR);
  return { workers: workersFor(cores, cores * idle), loadFactor, testTimeout: timeoutFor(loadFactor) };
}

/** Load of a CI runner: it is not shared, so all cores but one and the idle timeout. */
export function ciLoad(cores: number): Load {
  return { workers: Math.max(cores - 1, 1), loadFactor: 1, testTimeout: IDLE_TIMEOUT_MILLISECONDS };
}

/** The vitest flags a suite gets for a load, plus the JSON report file for the budget. */
export function testArgs(load: Load, reportFile?: string): string[] {
  const args = [`--maxWorkers=${load.workers}`, `--testTimeout=${load.testTimeout}`];
  if (reportFile !== undefined) args.push('--reporter=default', '--reporter=json', `--outputFile.json=${reportFile}`);
  return args;
}
