import { spawnSync } from 'node:child_process';

/** One issue-tracker label: its name, a 6-digit hex colour without `#`, and a short description. */
export interface Label {
  name: string;
  color: string;
  description: string;
}

/**
 * The port apply() reaches the issue tracker through. The real adapter runs
 * `gh`; tests hand in a fake, so no test reaches GitHub.
 */
export interface LabelTracker {
  /** The names of the tracker's labels, or `undefined` when the tracker cannot be reached (gh missing, not authenticated, no remote). */
  listLabels(cwd: string): Promise<string[] | undefined>;
  createLabel(cwd: string, label: Label): Promise<void>;
}

const quote = (value: string): string => JSON.stringify(value);

/** The `gh` command that creates `label`, quoted so it pastes into sh, cmd and PowerShell alike. */
export function labelCommand(label: Label): string {
  return `gh label create ${quote(label.name)} --color ${label.color} --description ${quote(label.description)}`;
}

/** The labels of `wanted` that are not in `existing`, in `wanted` order. */
export function missingLabels(wanted: Label[], existing: string[]): Label[] {
  const have = new Set(existing.map((name) => name.toLowerCase()));
  return wanted.filter((label) => !have.has(label.name.toLowerCase()));
}

/** One notice with the `gh label create` command of each label still missing; none when nothing is missing. */
function followUps(pending: Label[]): string[] {
  if (!pending.length) return [];
  return [
    'Could not create the issue-tracker labels with gh (not authenticated, or no GitHub remote). ' +
      `Run these commands in the project:\n${pending.map(labelCommand).join('\n')}`,
  ];
}

/**
 * Create the `wanted` labels the tracker lacks. Returns the follow-ups for the
 * summary: the commands of every label still missing, because the tracker is
 * absent or unreachable, or because a create failed. A dry run asks the
 * tracker nothing.
 */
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

// gh ships a real executable on every OS, so no shell: arguments with spaces stay intact on Windows.
const gh = (cwd: string, args: string[]) => spawnSync('gh', args, { cwd, encoding: 'utf8' });

/** The real adapter: the `gh` CLI against the repo of the Target's git remote. */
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
