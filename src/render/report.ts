import type { Facts, Finding } from '../facts';
import { mergeObjects } from '../json-merge';
import { retiredAdrFiles } from '../manifest';
import type { Action, JsonObject } from '../types';

export type Ownership = 'tool' | 'seeded' | 'block' | 'merged' | 'lines' | 'symlink';

export interface RenderedFile {
  path: string;
  owner: Ownership;
  marker?: 'html' | 'hash';
  block?: string;
  target?: string;
  patch?: JsonObject;
}

export interface RenderReport {
  harnessVersion: string;
  packs: string[];
  facts: Omit<Facts, 'existing'>;
  existing: Finding[];
  files: RenderedFile[];
  scripts: Record<string, string>;
  devDependencies: string[];
  commands: string[];
  retiredAdrs: string[];
  labels: { name: string; color: string; description: string }[];
  notices: string[];
}

export interface ReportInput {
  harnessVersion: string;
  packs: string[];
  facts: Facts;
  actions: Action[];
  projectAdrs: string[];
}

type FileAction = Extract<
  Action,
  { kind: 'writeFile' | 'copyAsset' | 'mergeJson' | 'appendLines' | 'symlink' | 'managedBlock' }
>;

const FILE_OF: { [K in FileAction['kind']]: (action: Extract<FileAction, { kind: K }>) => RenderedFile } = {
  writeFile: (action) => ({ path: action.path, owner: action.overwrite ? 'tool' : 'seeded' }),
  copyAsset: (action) => ({ path: action.to, owner: 'tool' }),
  mergeJson: (action) => ({ path: action.path, owner: 'merged', patch: action.patch }),
  appendLines: (action) => ({ path: action.path, owner: 'lines' }),
  symlink: (action) => ({ path: action.path, owner: 'symlink', target: action.target }),
  managedBlock: (action) => ({
    path: action.path,
    owner: 'block',
    marker: action.comment,
    ...(action.name ? { block: action.name } : {}),
  }),
};

function fileOf(action: Action): RenderedFile | undefined {
  if (!(action.kind in FILE_OF)) return undefined;
  const toFile = FILE_OF[action.kind as FileAction['kind']] as (action: FileAction) => RenderedFile;
  return toFile(action as FileAction);
}

function filesOf(actions: Action[]): RenderedFile[] {
  const byKey = new Map<string, RenderedFile>();
  for (const file of actions.map(fileOf)) {
    if (!file) continue;
    const key = `${file.path}#${file.block ?? ''}`;
    const earlier = byKey.get(key);
    if (!earlier) byKey.set(key, file);
    else if (earlier.patch && file.patch) earlier.patch = mergeObjects(earlier.patch, file.patch);
  }
  return [...byKey.values()];
}

function commandsOf(actions: Action[]): string[] {
  return actions.flatMap((action) => {
    if (action.kind === 'runCommand') return [[action.command, ...action.args].join(' ')];
    if (action.kind === 'normalizeLineEndings') return [`(normalize CRLF to LF below ${action.dir})`];
    return [];
  });
}

function retiredOf(actions: Action[], projectAdrs: string[]): string[] {
  return actions.flatMap((action) => (action.kind === 'retireAdrs' ? retiredAdrFiles(projectAdrs, action.policy) : []));
}

export function renderReport(input: ReportInput): RenderReport {
  const { actions } = input;
  const { existing, ...facts } = input.facts;
  return {
    harnessVersion: input.harnessVersion,
    packs: input.packs,
    facts,
    existing,
    files: filesOf(actions),
    scripts: Object.assign({}, ...actions.map((a) => (a.kind === 'mergePackageJson' ? a.patch.scripts : {}))),
    devDependencies: [...new Set(actions.flatMap((a) => (a.kind === 'installDeps' ? a.dev : [])))],
    commands: commandsOf(actions),
    retiredAdrs: retiredOf(actions, input.projectAdrs),
    labels: actions.flatMap((a) => (a.kind === 'ensureLabels' ? a.labels : [])),
    notices: actions.flatMap((a) => (a.kind === 'notice' ? [a.message] : [])),
  };
}
