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

/**
 * skills installs the curated, commit-pinned skills set. The lock the CLI ships
 * (`assets/skills-lock.json`) is written to the Target and restored into
 * `.agents/skills` (the Matt Pocock plugin is never enabled). Then drive sets
 * itself up without prompts and the commit skill wires `.husky/commit-msg`.
 * The commands run in order after husky's own `npx husky`, through the injected
 * exec, so tests never reach the network. The lock is seeded: the project owns it.
 * drive wires `mh check --root docs/learnings/drive` into `check:docs`, and that
 * check needs the folder, so an empty store folder is seeded before drive runs.
 */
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
