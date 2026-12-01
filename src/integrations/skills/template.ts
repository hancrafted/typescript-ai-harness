import type { CuratedSource } from '../../skills-lock';
import { SKILLS_CLI } from '../../skills-lock';

const HANCRAFTED = ['commit', 'to-review', 'cleanup', 'drive', 'learnings'];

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

export const SKILL_RUNTIME_DEPS = ['yaml'];

export const LOCK_FILE = 'skills-lock.json';

export const INSTALL_COMMAND = {
  command: 'npx',
  args: ['--yes', SKILLS_CLI, 'experimental_install', '--agent', 'claude-code'],
};

export const DRIVE_SETUP_COMMAND = {
  command: 'node',
  args: ['.agents/skills/drive/scripts/drive.ts', 'setup', '--approve-learnings', '--agent-type', 'archgate:developer'],
};

export const COMMIT_GATE_COMMAND = { command: 'sh', args: ['.agents/skills/commit/scripts/setup-husky'] };

export const GITIGNORE_LINES = ['.worktrees/', '.scratch/'];

export const DRIVE_GUARD = 'node .agents/skills/drive/scripts/drive.ts guard';

export const LEARNINGS_STORE_KEEP = 'docs/learnings/drive/.gitkeep';
