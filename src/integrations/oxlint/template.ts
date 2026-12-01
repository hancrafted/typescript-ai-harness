import { formatJson } from '../../json-format';
import type { CleanCodeRuleId, IntegrationId, JsonObject } from '../../types';

const RULE_LIMITS: Record<CleanCodeRuleId, number> = {
  complexity: 7,
  'max-lines-per-function': 30,
  'max-params': 3,
  'max-depth': 3,
  'max-lines': 250,
};

export const ALL_CLEAN_CODE_RULES = Object.keys(RULE_LIMITS) as CleanCodeRuleId[];

export const HARNESS_IGNORES = ['.agents/**', '.claude/**', '.worktrees/**'];

const TOOL_IGNORES = ['node_modules/**', 'dist/**', 'coverage/**'];

export function oxlintConfig(rules: CleanCodeRuleId[], selected: IntegrationId[]): string {
  const ignorePatterns = [...HARNESS_IGNORES, ...TOOL_IGNORES];
  if (selected.includes('archgate')) ignorePatterns.push('.archgate/**');
  const config: JsonObject = {
    $schema: './node_modules/oxlint/configuration_schema.json',
    plugins: ['typescript', 'oxc'],
    categories: { correctness: 'error' },
    ignorePatterns,
    rules: {
      'typescript/no-floating-promises': 'error',
      'typescript/no-unnecessary-type-assertion': 'error',
      ...Object.fromEntries(rules.map((rule) => [rule, ['error', { max: RULE_LIMITS[rule] }]])),
    },
    overrides: [{ files: ['**/*.test.ts'], rules: { 'max-lines-per-function': 'off', 'max-lines': 'off' } }],
  };
  return formatJson(config);
}
