import type { Facts, Finding } from '../facts';
import { mergeObjects } from '../json-merge';
import { retiredAdrFiles } from '../manifest';
import type { Action, JsonObject } from '../types';

/**
 * How the harness owns a rendered path, so an agent knows how to bring it into a project:
 * `tool` replaces the whole file, `seeded` is written only when absent (the project owns it),
 * `block` owns only the text between the `harness:begin` / `harness:end` markers, `merged`
 * deep-merges JSON keys, `lines` appends missing lines, `symlink` is a real relative link.
 */
export type Ownership = 'tool' | 'seeded' | 'block' | 'merged' | 'lines' | 'symlink';

export interface RenderedFile {
  path: string;
  owner: Ownership;
  /** `block` only: the marker syntax, and the block name when a file holds several. */
  marker?: 'html' | 'hash';
  block?: string;
  /** `symlink` only: the link target, relative to the link. */
  target?: string;
  /** `merged` only: the JSON the harness deep-merges into the file. Merge this, not the rendered file. */
  patch?: JsonObject;
}

/** What `typescript-ai-harness render` writes to `<out>/report.json` beside the rendered `<out>/target/`. */
export interface RenderReport {
  harnessVersion: string;
  packs: string[];
  facts: Omit<Facts, 'existing'>;
  /** The harness or toolchain parts the project already has (why the setup CLI would stop). */
  existing: Finding[];
  files: RenderedFile[];
  /** The `package.json` scripts the harness sets (key by key; other scripts stay). */
  scripts: Record<string, string>;
  /** Install specs for `npm install --save-dev`, in plan order. */
  devDependencies: string[];
  /** Commands the setup runs after install, in order, as one shell line each. */
  commands: string[];
  /** Files in the project's `.archgate/adrs/` that the bundle manifest retired; delete them and their `.claude/rules/` links. */
  retiredAdrs: string[];
  /** Tracker labels the harness creates (`gh label create <name> --color <color> --description <description>`). */
  labels: { name: string; color: string; description: string }[];
  notices: string[];
}

export interface ReportInput {
  harnessVersion: string;
  packs: string[];
  facts: Facts;
  actions: Action[];
  /** File names in the project's `.archgate/adrs/` (empty when absent). */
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

/** Pure: turn the composed greenfield plan into the ownership report an agent migrates a project with. */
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
