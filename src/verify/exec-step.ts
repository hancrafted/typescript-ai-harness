import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { cpus, tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

import { gitEnv } from '../git-env';
import { ciLoad, idleFraction, loadFromIdle, testArgs, type CpuTimes, type Load } from './load';
import type { Capabilities, Exec } from './scheduler';
import type { Requirement, Step, StepRun, VitestJsonReport } from './types';

const WINDOWS = process.platform === 'win32';

function quote(arg: string): string {
  return /[\s&|<>()^"]/.test(arg) ? `"${arg.replaceAll('"', '\\"')}"` : arg;
}

function envWithBin(root: string): NodeJS.ProcessEnv {
  const env = gitEnv();
  const key = Object.keys(env).find((name) => name.toUpperCase() === 'PATH') ?? 'PATH';
  env[key] = `${path.join(root, 'node_modules', '.bin')}${path.delimiter}${env[key] ?? ''}`;
  return env;
}

function spawnCollect(step: Step, args: string[], root: string): Promise<{ code: number; output: string }> {
  return new Promise((resolve, reject) => {
    const child = WINDOWS
      ? spawn([step.command, ...args].map(quote).join(' '), { cwd: root, env: envWithBin(root), shell: true })
      : spawn(step.command, args, { cwd: root, env: envWithBin(root) });
    const chunks: Buffer[] = [];
    child.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => chunks.push(chunk));
    child.on('error', reject);
    child.on('close', (code) => resolve({ code: code ?? 1, output: Buffer.concat(chunks).toString('utf8') }));
  });
}

function readReport(file: string): VitestJsonReport | undefined {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as VitestJsonReport;
  } catch {
    return undefined;
  }
}

function reportLocation(step: Step): { dir: string; file: string } | undefined {
  if (step.test?.suite !== 'fast') return undefined;
  const dir = mkdtempSync(path.join(tmpdir(), 'harness-verify-'));
  return { dir, file: path.join(dir, 'report.json') };
}

export function processExec(root: string, now: () => number): Exec {
  return async (step, load) => {
    const started = now();
    const report = reportLocation(step);
    const extra = load === undefined ? [] : testArgs(load, report?.file);
    try {
      const { code, output } = await spawnCollect(step, [...step.args, ...extra], root);
      const run: StepRun = { code, output, milliseconds: now() - started };
      if (report !== undefined) run.report = readReport(report.file);
      return run;
    } finally {
      if (report !== undefined) rmSync(report.dir, { recursive: true, force: true });
    }
  };
}

function packageScripts(root: string): Record<string, unknown> {
  try {
    const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as {
      scripts?: Record<string, unknown>;
    };
    return pkg.scripts ?? {};
  } catch {
    return {};
  }
}

export function diskCapabilities(root: string): Capabilities {
  const scripts = packageScripts(root);
  return {
    has(requirement: Requirement): boolean {
      if ('script' in requirement) return typeof scripts[requirement.script] === 'string';
      if ('file' in requirement) return existsSync(path.join(root, requirement.file));
      const bin = path.join(root, 'node_modules', '.bin', requirement.bin);
      return existsSync(WINDOWS ? `${bin}.cmd` : bin);
    },
  };
}

const sample = (): CpuTimes[] =>
  cpus().map(({ times }) => ({ idle: times.idle, busy: times.user + times.nice + times.sys + times.irq }));

const SAMPLE_MILLISECONDS = 200;

export async function sampleLoad(env: NodeJS.ProcessEnv = process.env): Promise<Load> {
  if (env.CI) return ciLoad(cpus().length);
  const before = sample();
  await sleep(SAMPLE_MILLISECONDS);
  return loadFromIdle(before.length, idleFraction(before, sample()));
}
