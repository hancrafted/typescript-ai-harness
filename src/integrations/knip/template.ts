import type { IntegrationId } from '../../types';
import { HARNESS_IGNORES } from '../oxlint/template';

const SKILL_ONLY_DEPENDENCIES = ['yaml'];

function toolsRunByScriptsOfOthers(selected: IntegrationId[]): string[] {
  return [
    ...(selected.includes('archgate') ? ['archgate'] : []),
    ...(selected.includes('husky') ? ['lint-staged'] : []),
    ...(selected.includes('mutation') ? ['fallow-type-aware'] : []),
  ];
}

const quoted = (values: string[]): string => `[${values.map((value) => `"${value}"`).join(', ')}]`;

export function knipConfig(selected: IntegrationId[]): string {
  const withArchgate = selected.includes('archgate');
  const project = ['src/**/*.ts', '*.ts'];
  if (withArchgate) project.push('.archgate/**/*.ts');

  const entry = [
    ...(withArchgate ? ['.archgate/adrs/*.rules.ts'] : []),
    ...(selected.includes('vitest') ? ['vitest.slow.config.ts', 'vitest.build.config.ts'] : []),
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
