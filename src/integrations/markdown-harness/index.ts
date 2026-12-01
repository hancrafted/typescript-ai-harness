import type { Integration } from '../../types';
import {
  ARCHGATE_DOCS_CONFIG,
  ARCHGATE_DOCS_CONFIG_PATH,
  checkDocsScript,
  MARKDOWN_HARNESS_CONFIG,
  MARKDOWN_HARNESS_DEP,
} from './template';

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
      ...(ctx.selected.includes('archgate')
        ? [
            {
              kind: 'writeFile' as const,
              path: ARCHGATE_DOCS_CONFIG_PATH,
              contents: ARCHGATE_DOCS_CONFIG,
              overwrite: false,
            },
          ]
        : []),
      { kind: 'mergePackageJson', patch: { scripts: { 'check:docs': checkDocsScript(ctx.selected) } } },
    ];
  },
};
