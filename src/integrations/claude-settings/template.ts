import type { JsonObject } from '../../types';

/** The team-shared file. Personal overrides belong in `settings.local.json`, which the harness never writes. */
export const SETTINGS_FILE = '.claude/settings.json';

/** Commands an unattended agent runs on its own: verify, worktrees, GitHub, drive and the harness CLI. */
export const ALLOW: string[] = [
  'Bash(npm run verify*)',
  'Bash(git worktree *)',
  'Bash(gh *)',
  'Bash(node .agents/skills/drive/scripts/*)',
  'Bash(npx typescript-ai-harness verify*)',
  'Bash(typescript-ai-harness verify*)',
  'Skill(archgate:architect)',
  'Skill(archgate:quality-manager)',
  'Skill(archgate:adr-author)',
];

/** Secrets stay unread: the Read tool and the common shell readers. */
export const DENY: string[] = [
  'Read(./.env)',
  'Read(./.env.*)',
  'Read(**/.env)',
  'Read(**/.env.*)',
  'Bash(cat .env*)',
  'Bash(grep * .env*)',
];

/** The Matt Pocock plugin is never enabled: its skills come pinned through `skills-lock.json`. */
export const settingsPatch = (): JsonObject => ({
  agent: 'archgate:developer',
  autoMemoryEnabled: false,
  extraKnownMarketplaces: {
    archgate: { source: { source: 'git', url: 'https://plugins.archgate.dev/archgate.git' } },
  },
  enabledPlugins: { 'archgate@archgate': true },
  permissions: { allow: ALLOW, deny: DENY },
});
