import type { JsonObject } from '../../types';

export const SETTINGS_FILE = '.claude/settings.json';

export const ALLOW: string[] = [
  'Bash(npm run verify*)',
  'Bash(git worktree *)',
  'Bash(gh issue view*)',
  'Bash(gh issue list*)',
  'Bash(gh issue create*)',
  'Bash(gh issue edit*)',
  'Bash(gh issue comment*)',
  'Bash(gh pr view*)',
  'Bash(gh pr list*)',
  'Bash(gh pr create*)',
  'Bash(gh pr checks*)',
  'Bash(gh pr diff*)',
  'Bash(gh label list*)',
  'Bash(gh run view*)',
  'Bash(gh run list*)',
  'Bash(node .agents/skills/drive/scripts/*)',
  'Bash(npx typescript-ai-harness verify*)',
  'Bash(typescript-ai-harness verify*)',
  'Skill(archgate:architect)',
  'Skill(archgate:quality-manager)',
  'Skill(archgate:adr-author)',
];

export const DENY: string[] = [
  'Read(./.env)',
  'Read(./.env.*)',
  'Read(**/.env)',
  'Read(**/.env.*)',
  'Bash(cat .env*)',
  'Bash(grep * .env*)',
];

export const settingsPatch = (): JsonObject => ({
  agent: 'archgate:developer',
  autoMemoryEnabled: false,
  extraKnownMarketplaces: {
    archgate: { source: { source: 'git', url: 'https://plugins.archgate.dev/archgate.git' } },
  },
  enabledPlugins: { 'archgate@archgate': true },
  permissions: { allow: ALLOW, deny: DENY },
});
