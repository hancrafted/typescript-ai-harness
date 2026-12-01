import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Who holds a lock; written to the lock folder so a waiter can say whom it waits for. */
export interface Holder {
  pid: number;
  branch: string;
  since: string;
  /** Tells two holders with the same pid apart, so a release removes only its own lock. */
  token: string;
}

export interface LockTiming {
  pollMilliseconds: number;
  timeoutMilliseconds: number;
  /** The holder touches its owner file this often. */
  heartbeatMilliseconds: number;
  /** A lock whose owner file was not touched for this long is stale, even when its pid is alive (pid reuse). */
  staleMilliseconds: number;
}

/** The clock, the process table and the wait, behind a port so the lock is testable without waiting. */
export interface LockPorts {
  isAlive(pid: number): boolean;
  now(): number;
  sleep(milliseconds: number): Promise<void>;
}

export interface LockOptions {
  timing: LockTiming;
  ports: LockPorts;
  branch: string;
  onWait?: (holder: Holder | null) => void;
}

const OWNER_FILE = 'owner.json';
/** A lock folder with no owner file this young is being created, not abandoned. */
const CREATION_GRACE_MILLISECONDS = 10_000;
const BUSY_CODES = new Set(['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES', 'EBUSY']);

const errorCode = (error: unknown): string => (error as NodeJS.ErrnoException).code ?? '';

/** `process.kill(pid, 0)` signals nothing; it only reports whether the process exists. Works on Windows. */
export function processIsAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return errorCode(error) === 'EPERM';
  }
}

function readHolder(lock: string): Holder | null {
  try {
    return JSON.parse(readFileSync(path.join(lock, OWNER_FILE), 'utf8')) as Holder;
  } catch {
    return null;
  }
}

function ageOf(file: string, now: number): number | null {
  const stats = statSync(file, { throwIfNoEntry: false });
  return stats === undefined ? null : now - stats.mtimeMs;
}

/** True when nobody is running the work the lock stands for. */
export function lockIsStale(lock: string, ports: LockPorts, timing: LockTiming): boolean {
  const holder = readHolder(lock);
  if (holder === null) return (ageOf(lock, ports.now()) ?? 0) > CREATION_GRACE_MILLISECONDS;
  if (!ports.isAlive(holder.pid)) return true;
  return (ageOf(path.join(lock, OWNER_FILE), ports.now()) ?? 0) > timing.staleMilliseconds;
}

function removeLock(lock: string): boolean {
  const parent = path.dirname(lock);
  try {
    const aside = mkdtempSync(path.join(parent, `${path.basename(lock)}.gone-`));
    renameSync(lock, path.join(aside, 'lock'));
    rmSync(aside, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}

function tryCreate(lock: string, holder: Holder): boolean {
  try {
    mkdirSync(lock);
  } catch (error) {
    if (BUSY_CODES.has(errorCode(error))) return false;
    throw error;
  }
  writeFileSync(path.join(lock, OWNER_FILE), JSON.stringify(holder));
  return true;
}

function describeHolder(holder: Holder | null): string {
  return holder === null
    ? 'an unknown holder'
    : `pid ${holder.pid} on ${holder.branch || 'a detached HEAD'} since ${holder.since}`;
}

async function acquire(lock: string, holder: Holder, options: LockOptions): Promise<void> {
  const { ports, timing } = options;
  const deadline = ports.now() + timing.timeoutMilliseconds;
  let waitedOnce = false;
  while (!tryCreate(lock, holder)) {
    if (lockIsStale(lock, ports, timing) && removeLock(lock)) continue;
    if (ports.now() >= deadline)
      throw new Error(
        `timed out after ${timing.timeoutMilliseconds / 1000} s waiting for the lock at ${lock}, held by ${describeHolder(readHolder(lock))}`,
      );
    if (!waitedOnce) options.onWait?.(readHolder(lock));
    waitedOnce = true;
    await ports.sleep(timing.pollMilliseconds);
  }
}

function startHeartbeat(lock: string, timing: LockTiming, ports: LockPorts): () => void {
  const timer = setInterval(() => {
    try {
      const now = new Date(ports.now());
      utimesSync(path.join(lock, OWNER_FILE), now, now);
    } catch {
      return;
    }
  }, timing.heartbeatMilliseconds);
  timer.unref();
  return () => clearInterval(timer);
}

function release(lock: string, token: string): void {
  if (readHolder(lock)?.token === token) removeLock(lock);
}

const SIGNALS = ['SIGINT', 'SIGTERM'] as const;

/** Releases the lock when the process is signalled, then lets the signal take its usual course. */
function releaseOnSignals(onSignal: () => void): () => void {
  const handler = (signal: NodeJS.Signals): void => {
    onSignal();
    for (const name of SIGNALS) process.removeListener(name, handler);
    if (process.listenerCount(signal) === 0) process.kill(process.pid, signal);
  };
  for (const name of SIGNALS) process.on(name, handler);
  return () => {
    for (const name of SIGNALS) process.removeListener(name, handler);
  };
}

/**
 * Runs `fn` while holding the lock folder at `lock`. A folder is created atomically on
 * every OS, so two processes never both hold it. A holder that died (its pid is gone)
 * or stopped touching its owner file leaves a stale lock, which the next waiter removes.
 */
export async function withLock<T>(lock: string, options: LockOptions, fn: () => Promise<T>): Promise<T> {
  mkdirSync(path.dirname(lock), { recursive: true });
  const token = `${process.pid}-${options.ports.now()}`;
  const holder: Holder = {
    pid: process.pid,
    branch: options.branch,
    since: new Date(options.ports.now()).toISOString(),
    token,
  };
  const stopSignals = releaseOnSignals(() => release(lock, token));
  let stopHeartbeat = (): void => undefined;
  try {
    await acquire(lock, holder, options);
    stopHeartbeat = startHeartbeat(lock, options.timing, options.ports);
    return await fn();
  } finally {
    stopHeartbeat();
    release(lock, token);
    stopSignals();
  }
}
