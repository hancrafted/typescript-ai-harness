import type { CuratedSource } from '../../skills-lock';
import { SKILLS_CLI } from '../../skills-lock';

/** hancrafted skills that drive the workflow and the commit gate. */
const HANCRAFTED = ['commit', 'to-review', 'cleanup', 'drive', 'learnings'];

/** The stable Matt Pocock skills: `engineering` and `productivity`, never `in-progress` or `misc`. */
const MATT_POCOCK = [
  'ask-matt',
  'code-review',
  'codebase-design',
  'diagnosing-bugs',
  'domain-modeling',
  'grill-me',
  'grill-with-docs',
  'grilling',
  'handoff',
  'implement',
  'implement-spec',
  'improve-codebase-architecture',
  'pr',
  'prototype',
  'research',
  'retro',
  'tdd',
  'teach',
  'to-questionnaire',
  'to-spec',
  'to-tickets',
  'triage',
  'wait-what',
  'wayfinder',
  'wizard',
  'writing-for-agents',
];

export const CURATED: CuratedSource[] = [
  { source: 'hancrafted/skills', skills: HANCRAFTED },
  { source: 'hancrafted/markdown-harness', skills: ['markdown-harness'] },
  { source: 'mattpocock/skills', skills: MATT_POCOCK },
];

/** drive reads YAML at runtime, so the Target needs the package (knip ignores it: only skills import it). */
export const SKILL_RUNTIME_DEPS = ['yaml'];

export const LOCK_FILE = 'skills-lock.json';

/** Restore every skill of the lock into `.agents/skills`, linked for Claude Code. Needs the network. */
export const INSTALL_COMMAND = {
  command: 'npx',
  args: ['--yes', SKILLS_CLI, 'experimental_install', '--agent', 'claude-code'],
};

/** drive writes `docs/drive/*` without a prompt; the learnings step is approved up front. */
export const DRIVE_SETUP_COMMAND = {
  command: 'node',
  args: ['.agents/skills/drive/scripts/drive.ts', 'setup', '--approve-learnings', '--agent-type', 'archgate:developer'],
};

/** The commit skill's own script owns `.husky/commit-msg`. */
export const COMMIT_GATE_COMMAND = { command: 'sh', args: ['.agents/skills/commit/scripts/setup-husky'] };

/** Local-only folders: agent worktrees and scratch notes never reach git. */
export const GITIGNORE_LINES = ['.worktrees/', '.scratch/'];

/** The line drive's guard runs in `.husky/pre-commit`; husky keeps it in a managed block. */
export const DRIVE_GUARD = 'node .agents/skills/drive/scripts/drive.ts guard';

/** drive's docs check reads this folder; `/learnings` fills it later. */
export const LEARNINGS_STORE_KEEP = 'docs/learnings/drive/.gitkeep';
