import type { Action } from './types';

export function summarize(actions: Action[]): string[] {
  return actions.map(describe);
}

function describe(action: Action): string {
  switch (action.kind) {
    case 'writeFile':
      return describeWrite(action);
    case 'mergePackageJson':
      return `merge  package.json scripts: ${Object.keys(action.patch.scripts ?? {}).join(', ')}`;
    case 'appendLines':
      return `append ${action.path} += ${action.lines.join(', ')}`;
    case 'installDeps':
      return `install ${action.dev.join(', ')}`;
    case 'runCommand':
      return `run    ${action.command} ${action.args.join(' ')}`;
    default:
      return describeBundle(action);
  }
}

function describeWrite(action: Extract<Action, { kind: 'writeFile' }>): string {
  return `${action.overwrite ? 'write ' : 'write?'} ${action.path}`;
}

type Basic = 'writeFile' | 'mergePackageJson' | 'appendLines' | 'installDeps' | 'runCommand';

function describeBundle(action: Exclude<Action, { kind: Basic }>): string {
  switch (action.kind) {
    case 'copyAsset':
      return `copy   ${action.to} (from bundled asset)`;
    case 'mergeJson':
      return `merge  ${action.path} keys: ${Object.keys(action.patch).join(', ')}`;
    case 'managedBlock':
      return `block  ${action.path} (harness:begin..harness:end)`;
    case 'symlink':
      return `symlink ${action.path} -> ${action.target}`;
    case 'retireAdrs':
      return 'retire harness ADRs the bundle manifest no longer ships';
    default:
      return describeMessage(action);
  }
}

function describeMessage(
  action: Extract<Action, { kind: 'notice' | 'ensureLabels' | 'normalizeLineEndings' }>,
): string {
  if (action.kind === 'normalizeLineEndings') return `eol    ${action.dir} (CRLF to LF)`;
  if (action.kind === 'notice') return `notice ${action.message}`;
  return `labels ensure ${action.labels.map((label) => label.name).join(', ')} (gh)`;
}
