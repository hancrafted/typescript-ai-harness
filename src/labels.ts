import { spawnSync } from 'node:child_process';

export interface Label {
  name: string;
  color: string;
  description: string;
}

export interface LabelTracker {
  listLabels(cwd: string): Promise<string[] | undefined>;
  createLabel(cwd: string, label: Label): Promise<void>;
}

const quote = (value: string): string => JSON.stringify(value);

export function labelCommand(label: Label): string {
  return `gh label create ${quote(label.name)} --color ${label.color} --description ${quote(label.description)}`;
}

export function missingLabels(wanted: Label[], existing: string[]): Label[] {
  const have = new Set(existing.map((name) => name.toLowerCase()));
  return wanted.filter((label) => !have.has(label.name.toLowerCase()));
}

function followUps(pending: Label[]): string[] {
  if (!pending.length) return [];
  return [
    'Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote). ' +
      `Run these commands in the project:\n${pending.map(labelCommand).join('\n')}`,
  ];
}

export async function ensureLabels(
  wanted: Label[],
  target: { cwd: string; dryRun: boolean; tracker?: LabelTracker; log: (message: string) => void },
): Promise<string[]> {
  const { cwd, tracker, log } = target;
  if (!wanted.length) return [];
  log(`labels ensure ${wanted.map((label) => label.name).join(', ')}`);
  if (target.dryRun) return [];
  const existing = tracker ? await tracker.listLabels(cwd) : undefined;
  if (!tracker || !existing) return followUps(wanted);
  const failed: Label[] = [];
  for (const label of missingLabels(wanted, existing)) {
    log(`label  create ${label.name}`);
    await tracker.createLabel(cwd, label).catch(() => failed.push(label));
  }
  return followUps(failed);
}

const gh = (cwd: string, args: string[]) => spawnSync('gh', args, { cwd, encoding: 'utf8' });

export const ghTracker: LabelTracker = {
  async listLabels(cwd) {
    const result = gh(cwd, ['label', 'list', '--limit', '1000', '--json', 'name', '--jq', '.[].name']);
    if (result.error || result.status !== 0) return undefined;
    return result.stdout.split(/\r?\n/).filter(Boolean);
  },
  async createLabel(cwd, label) {
    const result = gh(cwd, ['label', 'create', label.name, '--color', label.color, '--description', label.description]);
    if (result.error || result.status !== 0) {
      throw new Error(`gh label create ${label.name} failed: ${result.stderr || result.error?.message}`);
    }
  },
};
