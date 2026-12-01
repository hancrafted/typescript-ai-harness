import { harnessAdrs } from '../../bundle';
import type { Action, Ctx, Integration } from '../../types';
import { AGENT_DOCS } from './docs';
import { agentsBlock, CLAUDE_MD, codingStandardsBlock, TRACKER_LABELS } from './template';

function standardsActions(ctx: Ctx): Action[] {
  if (!ctx.selected.includes('archgate')) return [];
  const body = codingStandardsBlock(harnessAdrs(ctx.answers.archgate?.packs));
  return [{ kind: 'managedBlock', path: 'CODING_STANDARDS.md', body, comment: 'html' }];
}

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
