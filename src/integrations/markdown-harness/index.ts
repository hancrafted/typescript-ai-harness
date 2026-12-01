import type { Integration } from '../../types';
import { checkDocsScript, MARKDOWN_HARNESS_CONFIG, MARKDOWN_HARNESS_DEP } from './template';

/**
 * markdown-harness governs the frontmatter of the docs that agents maintain:
 * decision records, agent docs, archgate ADRs and the glossary. The root config
 * is Seeded (write-if-absent): the project adds its own rules to it. husky puts
 * `check:docs` in the fast lanes (`verify:commit` and `verify`).
 */
export const markdownHarness: Integration = {
  id: 'markdown-harness',
  label: 'markdown-harness — frontmatter governance for agent-maintained docs',
  devDependencies: [MARKDOWN_HARNESS_DEP],

  plan(ctx) {
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      {
        kind: 'writeFile',
        path: 'markdown-harness.config.yaml',
        contents: MARKDOWN_HARNESS_CONFIG,
        overwrite: false,
      },
      { kind: 'mergePackageJson', patch: { scripts: { 'check:docs': checkDocsScript(ctx.selected) } } },
    ];
  },
};
