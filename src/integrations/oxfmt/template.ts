import { formatJson } from '../../json-format';
import type { IntegrationId, JsonObject } from '../../types';
import { HARNESS_IGNORES } from '../oxlint/template';

export function oxfmtConfig(selected: IntegrationId[]): string {
  const ignorePatterns = [...HARNESS_IGNORES, 'node_modules/**', 'dist/**', 'coverage/**'];
  if (selected.includes('archgate')) ignorePatterns.push('.archgate/**/*.ts');
  const config: JsonObject = {
    $schema: './node_modules/oxfmt/configuration_schema.json',
    printWidth: 120,
    singleQuote: true,
    sortImports: {},
    sortPackageJson: false,
    ignorePatterns,
  };
  return formatJson(config);
}
