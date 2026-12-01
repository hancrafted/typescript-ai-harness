import type { Integration } from '../../types';
import { SETTINGS_FILE, settingsPatch } from './template';

/**
 * claude-settings writes the team's Claude Code defaults into
 * `.claude/settings.json` as a JSON merge, so keys the project (or drive's
 * SubagentStart/Stop hooks, which land later) already put there survive.
 * `settings.local.json` is personal and never touched.
 */
export const claudeSettings: Integration = {
  id: 'claude-settings',
  label: 'claude settings — archgate agent and plugin, unattended allowlist, .env read deny',
  devDependencies: [],

  plan() {
    return [{ kind: 'mergeJson', path: SETTINGS_FILE, patch: settingsPatch() }];
  },
};
