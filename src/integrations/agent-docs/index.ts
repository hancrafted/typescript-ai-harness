import type { Action, Ctx, Integration } from '../../types';
import { harnessAdrs } from '../archgate';
import { AGENT_DOCS } from './docs';
import { agentsBlock, CLAUDE_MD, codingStandardsBlock, TRACKER_LABELS } from './template';

/** CODING_STANDARDS.md exists only when archgate installs harness ADRs for it to list. */
function standardsActions(ctx: Ctx): Action[] {
  if (!ctx.selected.includes('archgate')) return [];
  const body = codingStandardsBlock(harnessAdrs(ctx.answers.archgate?.packs));
  return [{ kind: 'managedBlock', path: 'CODING_STANDARDS.md', body, comment: 'html' }];
}

/**
 * agent-docs sets up the engineering skills without an interactive setup run:
 * the docs/agents templates (CLI-owned, rewritten on every run), the managed
 * block of AGENTS.md (the project owns the text around it), a CLAUDE.md that
 * imports AGENTS.md (seeded), CODING_STANDARDS.md for `/code-review`, and the
 * triage and `wayfinder:*` labels on the tracker. drive owns
 * `docs/agents/grilling-format.md`, so it is never written here.
 */
export const agentDocs: Integration = {
  id: 'agent-docs',
  label: 'agent docs — docs/agents, AGENTS.md rules, CODING_STANDARDS.md, tracker labels',
  devDependencies: [],

  plan(ctx) {
    return [
      ...Object.entries(AGENT_DOCS).map(([path, contents]): Action => ({
        kind: 'writeFile',
        path,
        contents,
        overwrite: true,
      })),
      {
        kind: 'managedBlock',
        path: 'AGENTS.md',
        body: agentsBlock(ctx.selected.includes('archgate')),
        comment: 'html',
      },
      { kind: 'writeFile', path: 'CLAUDE.md', contents: CLAUDE_MD, overwrite: false },
      ...standardsActions(ctx),
      { kind: 'ensureLabels', labels: TRACKER_LABELS },
    ];
  },
};
