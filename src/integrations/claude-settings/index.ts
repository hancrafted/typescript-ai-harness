import type { Integration } from '../../types';
import { SETTINGS_FILE, settingsPatch } from './template';

export const claudeSettings: Integration = {
  id: 'claude-settings',
  label: 'claude settings — archgate agent and plugin, unattended allowlist, .env read deny',
  devDependencies: [],

  plan() {
    return [{ kind: 'mergeJson', path: SETTINGS_FILE, patch: settingsPatch() }];
  },
};
