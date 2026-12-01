import { formatJson } from '../../json-format';
import type { IntegrationId, JsonObject } from '../../types';
import { HARNESS_IGNORES } from '../oxlint/template';

/**
 * `.oxfmtrc.json`: printWidth 120 for diff stability, import sorting on (oxfmt's
 * built-in, no plugin). Key order of package.json is left to the project. The
 * archgate workspace code is excluded: the bundled rules and the generated
 * `rules.d.ts` are tool-owned and overwritten on every run, so reformatting
 * them would only drift.
 */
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
