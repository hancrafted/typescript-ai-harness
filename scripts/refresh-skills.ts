import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { gitEnv } from '../src/git-env';
import { CURATED } from '../src/integrations/skills/template';
import {
  formatLock,
  refreshLock,
  resolveSkillsLockPath,
  SKILLS_CLI,
  type SkillsLock,
  type SkillsRegistry,
} from '../src/skills-lock';

function capture(command: string, args: string[], cwd: string): string {
  const result = spawnSync(command, args, {
    cwd,
    env: gitEnv(),
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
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
  async resolve(source, commit, names) {
    const scratch = mkdtempSync(join(tmpdir(), 'harness-skills-'));
    try {
      writeFileSync(join(scratch, 'package.json'), '{"name":"scratch","private":true}\n');
      capture('git', ['init', '--quiet'], scratch);
      const args = ['--yes', SKILLS_CLI, 'add', `${source}#${commit}`, '--agent', 'claude-code', '--yes'];
      capture('npx', [...args, '--skill', ...names], scratch);
      return (JSON.parse(readFileSync(join(scratch, 'skills-lock.json'), 'utf8')) as SkillsLock).skills;
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  },
};

const lock = await refreshLock(CURATED, githubRegistry);
writeFileSync(resolveSkillsLockPath(), formatLock(lock));
console.log(`✓ refreshed ${Object.keys(lock.skills).length} skill(s) in assets/skills-lock.json`);
