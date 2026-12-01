import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { HARNESS_VERSION } from './harness-config';

const SKILLS = path.resolve(import.meta.dirname, '..', 'skills');

interface SkillFrontmatter {
  name: string;
  description: string;
  metadata?: { version?: string; internal?: boolean };
}

function skill(name: string): { frontmatter: SkillFrontmatter; body: string } {
  const text = readFileSync(path.join(SKILLS, name, 'SKILL.md'), 'utf8');
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text);
  if (!match) throw new Error(`${name}/SKILL.md has no frontmatter`);
  return { frontmatter: parse(match[1] as string) as SkillFrontmatter, body: match[2] as string };
}

describe('success cases', () => {
  it('ships harness-update as an installable skill with a name and a description', () => {
    // ARRANGE
    const name = 'harness-update';
    // ACT
    const { frontmatter } = skill(name);
    // ASSERT
    expect(frontmatter.name).toBe(name);
    expect(frontmatter.description.length).toBeGreaterThan(0);
    expect(frontmatter.metadata?.internal).not.toBe(true);
  });

  it('is versioned with the CLI and renders the greenfield harness of that same version', () => {
    // ARRANGE
    const render = `npx --yes @hancrafted/typescript-ai-harness@${HARNESS_VERSION} render`;
    // ACT
    const { frontmatter, body } = skill('harness-update');
    // ASSERT
    expect(frontmatter.metadata?.version).toBe(HARNESS_VERSION);
    expect(body).toContain(render);
  });
});

describe('failure cases', () => {
  it('hides every other skill of this repo from a plain `npx skills add hancrafted/typescript-ai-harness`', () => {
    // ARRANGE
    const others = readdirSync(SKILLS).filter((name) => name !== 'harness-update');
    // ACT
    const exposed = others.filter((name) => skill(name).frontmatter.metadata?.internal !== true);
    // ASSERT
    expect(exposed).toEqual([]);
  });
});

describe('edge cases', () => {
  it('keeps every file the skill links to inside the skill folder', () => {
    // ARRANGE
    const folder = path.join(SKILLS, 'harness-update');
    const { body } = skill('harness-update');
    // ACT
    const links = [...body.matchAll(/\]\(([^)#]+)\)/g)].map((m) => m[1] as string).filter((l) => !/^https?:/.test(l));
    // ASSERT
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(readdirSync(path.dirname(path.join(folder, link)))).toContain(path.basename(link));
  });
});
