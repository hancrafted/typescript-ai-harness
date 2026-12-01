import { formatLock, readSkillsLock, resolveSkillsLockPath } from '../../skills-lock';
import type { Action, Integration } from '../../types';
import {
  COMMIT_GATE_COMMAND,
  DRIVE_SETUP_COMMAND,
  GITIGNORE_LINES,
  INSTALL_COMMAND,
  LEARNINGS_STORE_KEEP,
  LOCK_FILE,
  SKILL_RUNTIME_DEPS,
} from './template';

export const skills: Integration = {
  id: 'skills',
  label: 'skills — curated agent skills pinned by commit, drive set up for worktrees',
  devDependencies: SKILL_RUNTIME_DEPS,

  plan() {
    const lock = readSkillsLock(resolveSkillsLockPath());
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      { kind: 'appendLines', path: '.gitignore', lines: GITIGNORE_LINES },
      { kind: 'writeFile', path: LOCK_FILE, contents: formatLock(lock), overwrite: false },
      { kind: 'writeFile', path: LEARNINGS_STORE_KEEP, contents: '', overwrite: false },
      { kind: 'appendLines', path: '.gitattributes', lines: ['* text=auto eol=lf'] },
      { kind: 'runCommand', ...INSTALL_COMMAND },
      { kind: 'normalizeLineEndings', dir: '.agents/skills' },
      { kind: 'runCommand', ...DRIVE_SETUP_COMMAND },
      { kind: 'runCommand', ...COMMIT_GATE_COMMAND },
    ] satisfies Action[];
  },
};
