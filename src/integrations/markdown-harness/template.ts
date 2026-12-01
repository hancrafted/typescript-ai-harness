import type { IntegrationId } from '../../types';

export const MARKDOWN_HARNESS_DEP = '@hancrafted/markdown-harness@~0.0.7';

export const ARCHGATE_DOCS_CONFIG_PATH = '.archgate/markdown-harness.config.yaml';

export function checkDocsScript(selected: IntegrationId[]): string {
  const runs = ['mh check'];
  if (selected.includes('archgate')) runs.push(`mh check --root .archgate --config ${ARCHGATE_DOCS_CONFIG_PATH}`);
  return runs.join(' && ');
}

export const MARKDOWN_HARNESS_CONFIG = `# markdown-harness.config.yaml — governance for the docs that agents maintain.
#
# Rules are ordered and the first match wins. A path no rule names is
# ungoverned. Add a rule here to govern more paths.
frontmatter:
  rules:
    - ruleId: decision-record
      folders: [docs/decision-records/]
      intent: A decision record keeps the reason for one design decision, so it says what it is and names the decision
      fields:
        type:
          presence: required
          allowed:
            - value: decision-record
              intent: The reason for one design decision, written by the domain-modeling skill.
        title:
          presence: required
    - ruleId: agent-doc
      folders: [docs/agents/]
      intent: The files in docs/agents/ tell the agent skills how this repo works, so every file says it is an agent doc
      fields:
        type:
          presence: required
          allowed:
            - value: agent-doc
              intent: Method and setup that the agent skills read.
    - ruleId: glossary
      folders: [./]
      fileNames: [GLOSSARY.md]
      intent: The glossary holds the ubiquitous language, so it says what it is
      fields:
        type:
          presence: required
          allowed:
            - value: glossary
              intent: The terms of this project, each with the one meaning it has here.
`;

export const ARCHGATE_DOCS_CONFIG = `# markdown-harness config for .archgate/. The walker never enters a dot-directory,
# so check:docs runs a second time with --root .archgate and this config. From
# that root, the ADR folder is adrs/. The root config does not govern a top-level adrs/ of the project.
frontmatter:
  rules:
    - ruleId: archgate-adr
      folders: [adrs/]
      intent: archgate reads an ADR by its frontmatter, so every ADR says it is an ADR and names its decision
      fields:
        type:
          presence: required
          allowed:
            - value: adr
              intent: An archgate ADR in .archgate/adrs/.
        title:
          presence: required
`;
