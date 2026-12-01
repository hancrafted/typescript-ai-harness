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
