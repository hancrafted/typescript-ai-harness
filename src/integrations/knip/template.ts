import { formatJson } from '../../json-format';
import type { IntegrationId, JsonObject } from '../../types';
import { HARNESS_IGNORES } from '../oxlint/template';

const SKILL_ONLY_DEPENDENCIES = ['yaml'];

function toolsRunByScriptsOfOthers(selected: IntegrationId[]): string[] {
  return [
    ...(selected.includes('archgate') ? ['archgate'] : []),
    ...(selected.includes('husky') ? ['lint-staged'] : []),
    ...(selected.includes('mutation') ? ['fallow-type-aware'] : []),
  ];
}

export function knipConfig(selected: IntegrationId[]): string {
  const withArchgate = selected.includes('archgate');
  const project = ['src/**/*.ts', '*.ts'];
  if (withArchgate) project.push('.archgate/**/*.ts');

  const entry = [
    ...(withArchgate ? ['.archgate/adrs/*.rules.ts'] : []),
    ...(selected.includes('vitest') ? ['vitest.slow.config.ts', 'vitest.build.config.ts'] : []),
    ...(selected.includes('vitest') && selected.includes('mutation') ? ['vitest.mutation.config.ts'] : []),
  ];
  const config: JsonObject = {
    $schema: 'https://unpkg.com/knip@6/schema.json',
    ...(entry.length > 0 ? { entry } : {}),
    project,
    ignore: HARNESS_IGNORES,
    ignoreDependencies: [...SKILL_ONLY_DEPENDENCIES, ...toolsRunByScriptsOfOthers(selected)],
    ignoreExportsUsedInFile: true,
  };
  return formatJson(config);
}
