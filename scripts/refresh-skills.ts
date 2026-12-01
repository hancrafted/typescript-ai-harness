// Refresh the curated skills lock (`assets/skills-lock.json`) to the latest
// upstream commit of each source. Run before each release: "latest" then means
// "latest when we release", and every entry stays pinned to a commit. The real
// registry adapter lives here; the logic is in src/skills-lock.ts and is tested
// against a fake. Repo-local release tooling — never shipped into Target projects.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CURATED } from '../src/integrations/skills/template';
import {
  formatLock,
  type LockEntry,
  refreshLock,
  resolveSkillsLockPath,
  SKILLS_CLI,
  type SkillsLock,
  type SkillsRegistry,
} from '../src/skills-lock';

function capture(command: string, args: string[], cwd: string): string {
  const result = spawnSync(command, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32' });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed:\n${result.stderr}`);
  return result.stdout;
}

const githubRegistry: SkillsRegistry = {
  async latestCommit(source) {
    const [line] = capture('git', ['ls-remote', `https://github.com/${source}.git`, 'HEAD'], tmpdir()).split('\n');
    const commit = line?.split('\t')[0];
    if (!commit) throw new Error(`no HEAD found for ${source}`);
    return commit;
  },
  // The skills CLI computes each skill's hash itself: install into a scratch project and read its lock.
  async resolve(source, commit, names) {
    const scratch = mkdtempSync(join(tmpdir(), 'harness-skills-'));
    try {
      writeFileSync(join(scratch, 'package.json'), '{"name":"scratch","private":true}\n');
      capture('git', ['init', '--quiet'], scratch);
      const args = ['--yes', SKILLS_CLI, 'add', `${source}#${commit}`, '--agent', 'claude-code', '--yes'];
      capture('npx', [...args, '--skill', ...names], scratch);
      return (JSON.parse(readFileSync(join(scratch, 'skills-lock.json'), 'utf8')) as SkillsLock).skills as Record<
        string,
        LockEntry
      >;
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  },
};

const lock = await refreshLock(CURATED, githubRegistry);
writeFileSync(resolveSkillsLockPath(), formatLock(lock));
console.log(`✓ refreshed ${Object.keys(lock.skills).length} skill(s) in assets/skills-lock.json`);
