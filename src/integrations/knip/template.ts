import type { IntegrationId } from '../../types';
import { HARNESS_IGNORES } from '../oxlint/template';

/** Dependencies only skills import (drive reads YAML); the project itself never does. */
const SKILL_ONLY_DEPENDENCIES = ['yaml'];

/** Tools the `verify` subcommand, the git hooks and fallow run by name; no script of package.json mentions them. */
function toolsRunByScriptsOfOthers(selected: IntegrationId[]): string[] {
  return [
    ...(selected.includes('archgate') ? ['archgate'] : []),
    ...(selected.includes('husky') ? ['lint-staged'] : []),
    ...(selected.includes('mutation') ? ['fallow-type-aware'] : []),
  ];
}

const quoted = (values: string[]): string => `[${values.map((value) => `"${value}"`).join(', ')}]`;

/**
 * knip's `knip.json`. Zero-config auto-detection already resolves entry points
 * from `package.json` (main/bin/exports) and `*.test.ts`, so we set only
 * `project` (the file universe to check) plus `ignoreExportsUsedInFile` (don't
 * flag an export that is only consumed inside its own file).
 *
 * When archgate is also selected, its `.archgate/adrs/*.rules.ts` files are
 * executed by `archgate check` rather than imported, so they are declared as
 * entry points (and folded into `project`) to keep them off the "unused"
 * report (ADR-0008 cross-Integration composition). Assembled as oxfmt-clean JSON (inline arrays, no trailing
 * comma) so the file passes a target's own `oxfmt --check .`.
 */
export function knipConfig(selected: IntegrationId[]): string {
  const withArchgate = selected.includes('archgate');
  const project = ['src/**/*.ts', '*.ts'];
  if (withArchgate) project.push('.archgate/**/*.ts');

  const entry = [
    ...(withArchgate ? ['.archgate/adrs/*.rules.ts'] : []),
    ...(selected.includes('vitest') ? ['vitest.slow.config.ts'] : []),
    ...(selected.includes('vitest') && selected.includes('mutation') ? ['vitest.mutation.config.ts'] : []),
  ];
  const lines = ['"$schema": "https://unpkg.com/knip@6/schema.json"'];
  if (entry.length > 0) lines.push(`"entry": ${quoted(entry)}`);
  lines.push(`"project": ${quoted(project)}`);
  lines.push(`"ignore": ${quoted(HARNESS_IGNORES)}`);
  lines.push(`"ignoreDependencies": ${quoted([...SKILL_ONLY_DEPENDENCIES, ...toolsRunByScriptsOfOthers(selected)])}`);
  lines.push('"ignoreExportsUsedInFile": true');

  return `{\n${lines.map((line) => `  ${line}`).join(',\n')}\n}\n`;
}
