import { multiselect } from '@clack/prompts';

import { orExit } from '../../prompt-util';
import type { CleanCodeRuleId, Integration, OxlintChoice } from '../../types';
import { ALL_CLEAN_CODE_RULES, oxlintConfig } from './template';

const RULE_OPTIONS = ALL_CLEAN_CODE_RULES.map((rule) => ({ value: rule, label: rule }));

export const oxlint: Integration = {
  id: 'oxlint',
  label: 'oxlint — type-aware linting',
  devDependencies: ['oxlint', 'oxlint-tsgolint'],

  recommended(): OxlintChoice {
    return { rules: ALL_CLEAN_CODE_RULES };
  },

  async promptSubOptions(): Promise<OxlintChoice> {
    const rules = orExit(
      await multiselect<CleanCodeRuleId>({
        message: 'oxlint: clean-code rules (space toggles, enter accepts all)',
        options: RULE_OPTIONS,
        initialValues: ALL_CLEAN_CODE_RULES,
        required: false,
      }),
    );
    return { rules };
  },

  plan(ctx, choice) {
    const rules = (choice as OxlintChoice | undefined)?.rules ?? ALL_CLEAN_CODE_RULES;
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      { kind: 'writeFile', path: '.oxlintrc.json', contents: oxlintConfig(rules, ctx.selected), overwrite: true },
      { kind: 'mergePackageJson', patch: { scripts: { lint: 'oxlint --type-aware .' } } },
    ];
  },
};
