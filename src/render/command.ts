import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { apply } from '../apply';
import { detect } from '../detect';
import type { Detector } from '../facts';
import { HARNESS_VERSION } from '../harness-config';
import { registry } from '../integrations/registry';
import { buildPlan } from '../plan';
import type { Answers, Exec } from '../types';
import { renderReport, type RenderReport } from './report';

export interface RenderIo {
  /** The project to read facts from. Nothing in it is changed. */
  cwd: string;
  print: (text: string) => void;
  printError: (text: string) => void;
  detect?: Detector;
}

const USAGE = 'usage: typescript-ai-harness render <out-dir> [--packs <pack>[,<pack>...]]';

interface RenderArgs {
  out: string;
  packs: string[];
}

function parse(args: string[]): RenderArgs | undefined {
  const packsAt = args.indexOf('--packs');
  const packs = packsAt === -1 ? [] : (args[packsAt + 1] ?? '').split(',').filter(Boolean);
  const positional = args.filter((arg, index) => !arg.startsWith('--') && (packsAt === -1 || index !== packsAt + 1));
  if (positional.length !== 1 || (packsAt !== -1 && !packs.length)) return undefined;
  return { out: positional[0] as string, packs };
}

/** The render installs and runs nothing: the report lists the installs and commands for the agent instead. */
const recordOnly: Exec = async () => undefined;

function projectAdrs(cwd: string): string[] {
  const dir = path.join(cwd, '.archgate', 'adrs');
  return existsSync(dir) ? readdirSync(dir).sort() : [];
}

function summary(report: RenderReport, out: string): string {
  return [
    `Rendered the greenfield harness ${report.harnessVersion} into ${path.join(out, 'target')}`,
    `Report: ${path.join(out, 'report.json')} (${report.files.length} files, ${report.devDependencies.length} dev dependencies, ${report.commands.length} commands)`,
    ...report.existing.map((finding) => `  existing: ${finding.where} (${finding.what})`),
    ...report.retiredAdrs.map((file) => `  retired ADR: .archgate/adrs/${file}`),
  ].join('\n');
}

/**
 * `typescript-ai-harness render <out-dir>`: compose the greenfield plan for every Integration
 * from the facts of the project in `cwd`, write it into `<out-dir>/target/`, and write the
 * ownership report to `<out-dir>/report.json`. Unlike setup, it never stops on a brownfield
 * project: it is how the harness update skill sees what the current harness looks like.
 */
export async function renderCommand(args: string[], io: RenderIo): Promise<number> {
  const parsed = parse(args);
  if (!parsed) {
    io.printError(USAGE);
    return 2;
  }
  const out = path.resolve(io.cwd, parsed.out);
  if (existsSync(out) && readdirSync(out).length) {
    io.printError(`${out} is not empty. Pass a new or empty folder.`);
    return 2;
  }
  const report = await render(out, parsed.packs, io);
  writeFileSync(path.join(out, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  io.print(summary(report, out));
  return 0;
}

/** The setup plan for every Integration, applied into `<out>/target/` with the brownfield findings set aside. */
async function render(out: string, packs: string[], io: RenderIo): Promise<RenderReport> {
  const facts = await (io.detect ?? detect)(io.cwd);
  const target = path.join(out, 'target');
  mkdirSync(target, { recursive: true });
  const answers: Answers = { integrations: registry.map((integration) => integration.id), archgate: { packs } };
  const actions = buildPlan(answers, { cwd: target, facts: { ...facts, existing: [] }, yes: true });
  await apply(actions, { cwd: target, exec: recordOnly });
  const projectAdrList = projectAdrs(io.cwd);
  return renderReport({ harnessVersion: HARNESS_VERSION, packs, facts, actions, projectAdrs: projectAdrList });
}
