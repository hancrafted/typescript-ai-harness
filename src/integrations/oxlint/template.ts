import { formatJson } from '../../json-format';
import type { CleanCodeRuleId, IntegrationId, JsonObject } from '../../types';

/** Reference limits for the five clean-code rules; the multiselect toggles which of them are written. */
const RULE_LIMITS: Record<CleanCodeRuleId, number> = {
  complexity: 7,
  'max-lines-per-function': 30,
  'max-params': 3,
  'max-depth': 3,
  'max-lines': 250,
};

export const ALL_CLEAN_CODE_RULES = Object.keys(RULE_LIMITS) as CleanCodeRuleId[];

/** Paths no tool of the harness may read: installed skills, agent state and worktree checkouts. */
export const HARNESS_IGNORES = ['.agents/**', '.claude/**', '.worktrees/**'];

const TOOL_IGNORES = ['node_modules/**', 'dist/**', 'coverage/**'];

/**
 * `.oxlintrc.json`. Type-aware rules are declared here but only run when oxlint
 * is started with `--type-aware` (verify does; lint-staged does not), so commits
 * stay fast. Tests are exempt from the size limits. The governance workspace
 * `.archgate/` is checked by `archgate check`, not by these rules, so it is
 * ignored when archgate is selected.
 */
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
