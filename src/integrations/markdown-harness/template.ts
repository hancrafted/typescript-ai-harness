import type { IntegrationId } from '../../types';

/**
 * Pinned on a `~` range: markdown-harness is pre-1.0, so a minor can change the
 * config contract the seeded root config is written against.
 */
export const MARKDOWN_HARNESS_DEP = '@hancrafted/markdown-harness@~0.0.7';

/**
 * The `check:docs` script. The walker never enters a dot-directory, so with
 * archgate selected `.archgate/adrs/` is reached by a second run with
 * `--root .archgate` (there the ADR folder is `adrs/`). Without archgate the
 * folder does not exist and `mh` would stop on the missing root (ADR-0008).
 */
export function checkDocsScript(selected: IntegrationId[]): string {
  const runs = ['mh check'];
  if (selected.includes('archgate')) runs.push('mh check --root .archgate');
  return runs.join(' && ');
}

/**
 * The seeded root `markdown-harness.config.yaml`. Rules are ordered and the
 * first match wins; every other path stays ungoverned, so a project adopts
 * governance path by path. Block style with plain scalars, so prettier and oxfmt
 * leave it as it is under any quote setting.
 */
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
    # The walker never enters .archgate/, so check:docs runs a second time with
    # --root .archgate. From that root, the ADR folder is adrs/.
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
