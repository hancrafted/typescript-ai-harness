import type { Integration } from '../types';
import { agentDocs } from './agent-docs';
import { archgate } from './archgate';
import { claudeSettings } from './claude-settings';
import { fallow } from './fallow';
import { githubCi } from './github-ci';
import { husky } from './husky';
import { knip } from './knip';
import { markdownHarness } from './markdown-harness';
import { mutation } from './mutation';
import { oxfmt } from './oxfmt';
import { oxlint } from './oxlint';
import { skills } from './skills';
import { trivy } from './trivy';
import { verify } from './verify';
import { vitest } from './vitest';

/**
 * The explicit, hand-maintained registry (ADR-0004). Order matters: it drives
 * the prompt order and the emission order of the composed plan — archgate lays
 * down the governance bundle before husky's `npx husky` run-command (the only
 * shell-out left after ADR-0005 v4 retired `archgate init`). knip, fallow and trivy add
 * no run-command, so their position is free; knip sits with the code-quality
 * checks, markdown-harness adds a
 * script only, agent-docs writes docs and asks the tracker for labels, github-ci writes the workflows (it needs nothing installed before them), and trivy (CI-only) trails at the end. Adding an Integration = new
 * folder + one line here. verify precedes husky: the hooks call its scripts. claude-settings merges `.claude/settings.json` before skills, whose drive setup adds its hooks to the same file. skills follows husky: its commands need the husky
 * folder (`npx husky`) and run drive's setup and the commit gate after it.
 */
export const registry: Integration[] = [
  archgate,
  oxlint,
  oxfmt,
  vitest,
  knip,
  fallow,
  mutation,
  markdownHarness,
  agentDocs,
  verify,
  claudeSettings,
  husky,
  skills,
  githubCi,
  trivy,
];
