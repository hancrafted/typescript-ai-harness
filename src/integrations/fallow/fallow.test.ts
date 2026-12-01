import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Detector, ZoneGlobs } from '../../facts';
import { run } from '../../run';
import type { Answers } from '../../types';

const FALLOW_BIN = resolve('node_modules/fallow/bin/fallow');

let cwd: string;

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-fallow-'));
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const write = (files: Record<string, string>): void => {
  for (const [path, contents] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, path)), { recursive: true });
    writeFileSync(join(cwd, path), contents);
  }
};

const detector =
  (zoneGlobs?: ZoneGlobs): Detector =>
  async () => ({
    defaultBranch: 'main',
    packageManager: 'npm',
    host: 'github',
    apiDependentTools: [],
    zoneGlobs,
    existing: [],
  });

async function generate(opts: { hmod?: boolean; zoneGlobs?: ZoneGlobs; devDependencies?: string[] } = {}) {
  const devDependencies = Object.fromEntries((opts.devDependencies ?? []).map((name) => [name, '1.0.0']));
  write({ 'package.json': JSON.stringify({ name: 'fx', private: true, type: 'module', devDependencies }) });
  const answers: Answers = { integrations: ['archgate', 'fallow'], archgate: { packs: opts.hmod ? ['hmod'] : [] } };
  await run(answers, { cwd, exec: async () => undefined, yes: true, detect: detector(opts.zoneGlobs) });
}

interface Finding {
  rule: string;
  from?: string;
  to?: string;
}

function pass(config: string[]): { exitCode: number; findings: Finding[] } {
  const args = [FALLOW_BIN, 'dead-code', '--format', 'json', '--quiet', ...config];
  const result = spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
  const report = JSON.parse(result.stdout) as Record<string, Record<string, string>[] | undefined>;
  const named = (key: string, rule: string, fields: [string, string?]): Finding[] =>
    (report[key] ?? []).map((item) => ({ rule, from: item[fields[0]], to: fields[1] ? item[fields[1]] : undefined }));
  const findings = [
    ...named('boundary_violations', 'boundary', ['from_path', 'to_path']),
    ...named('boundary_coverage_violations', 'coverage', ['path']),
    ...named('circular_dependencies', 'cycle', ['files']),
    ...named('unused_files', 'orphan', ['path']),
    ...named('unresolved_imports', 'unresolved', ['path']),
    ...named('unlisted_dependencies', 'unlisted', ['package_name']),
    ...named('dev_dependencies_in_production', 'dev-dependency', ['package_name']),
    ...named('policy_violations', 'policy', ['path']),
  ];
  return { exitCode: result.status ?? -1, findings };
}

function check(): { exitCode: number; findings: Finding[] } {
  const passes = [pass([])];
  if (existsSync(join(cwd, '.fallowrc.classifiers.json')))
    passes.push(pass(['--config', '.fallowrc.classifiers.json']));
  return {
    exitCode: Math.max(...passes.map((p) => p.exitCode)),
    findings: passes.flatMap((p) => p.findings),
  };
}

const rules = (findings: Finding[]): string[] => findings.map((finding) => finding.rule).sort();

const GREET_FILES = {
  'src/greet.ts': 'export const greet = (name: string): string => `Hello, ${name}`;\n',
  'src/greet.test.ts': "import { greet } from './greet';\nexport const spec = greet('you');\n",
};

describe('success cases', () => {
  describe('base rules without HMOD', () => {
    it('passes a clean source file and its test', async () => {
      // ARRANGE
      await generate();
      write(GREET_FILES);
      // ACT
      const result = check();
      // ASSERT
      expect(result).toEqual({ exitCode: 0, findings: [] });
    });
  });

  describe('zones from zoneGlobs', () => {
    const zoneGlobs: ZoneGlobs = {
      shared: { globs: ['src/shared/**'] },
      app: { globs: ['src/app/**'], allow: ['shared'] },
    };

    const layout = {
      'src/shared/clock.ts': 'export const now = 1;\n',
      'src/app/main.ts': "import { now } from '../shared/clock';\nexport const main = now;\n",
      'src/app/main.test.ts': "import { main } from './main';\nexport const spec = main;\n",
    };

    it('passes imports that follow the allowlists', async () => {
      // ARRANGE
      await generate({ zoneGlobs });
      write(layout);
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toEqual([]);
    });
  });

  describe('HMOD boundaries', () => {
    const zoneGlobs: ZoneGlobs = { core: { gate: true }, app: { allow: ['core'] }, solo: {} };

    const layout = {
      'src/packages/core/index.ts':
        "export { read } from './lib/read.impure';\nexport { twice } from './lib/twice.pure';\n",
      'src/packages/core/lib/read.impure.ts':
        "import { readFileSync } from 'node:fs';\nexport const read = (path: string): string => readFileSync(path, 'utf8');\n",
      'src/packages/core/lib/twice.pure.ts': 'export const twice = (n: number): number => n * 2;\n',
      'src/packages/app/index.ts': "import { twice } from '../core';\nexport const four = twice(2);\n",
      'src/packages/solo/index.ts': 'export const solo = 1;\n',
      'src/packages/core/lib/twice.test.ts': "import { twice } from './twice.pure';\nexport const spec = twice(1);\n",
    };

    it('passes a layout that follows every classifier and Package rule', async () => {
      // ARRANGE
      await generate({ hmod: true, zoneGlobs });
      write(layout);
      // ACT
      const result = check();
      // ASSERT
      expect(result).toEqual({ exitCode: 0, findings: [] });
    });
  });

  describe('generated files', () => {
    it('ships the rule pack and the pack reference only with HMOD', async () => {
      // ARRANGE
      // ACT
      await generate();
      // ASSERT
      const readRulePack = () => readFileSync(join(cwd, 'harness-hmod.rulepack.json'));
      expect(readRulePack).toThrow();
      expect(readFileSync(join(cwd, '.fallowrc.json'), 'utf8')).not.toContain('rulePacks');
    });

    it('bans every builtin in both spellings', async () => {
      // ARRANGE
      // ACT
      await generate({ hmod: true });
      // ASSERT
      const pack = JSON.parse(readFileSync(join(cwd, 'harness-hmod.rulepack.json'), 'utf8')) as {
        rules: { specifiers: string[] }[];
      };
      expect(pack.rules[0]?.specifiers).toEqual(
        expect.arrayContaining(['fs', 'node:fs', 'path', 'node:path', 'fs', 'node:test']),
      );
    });
  });
});

describe('failure cases', () => {
  describe('base rules without HMOD', () => {
    it('fails an import cycle', async () => {
      // ARRANGE
      await generate();
      write({
        ...GREET_FILES,
        'src/a.ts': "import { b } from './b';\nexport const a = (): number => b;\n",
        'src/b.ts': "import { a } from './a';\nexport const b: number = a.length;\n",
        'src/greet.test.ts':
          "import { a } from './a';\nimport { greet } from './greet';\nexport const spec = [a, greet];\n",
      });
      // ACT
      const result = check();
      // ASSERT
      expect(rules(result.findings)).toContain('cycle');
    });

    it('fails an orphan module', async () => {
      // ARRANGE
      await generate();
      write({ ...GREET_FILES, 'src/orphan.ts': 'export const lost = 1;\n' });
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(expect.objectContaining({ rule: 'orphan', from: 'src/orphan.ts' }));
    });

    it('fails an import that does not resolve', async () => {
      // ARRANGE
      await generate();
      write({ ...GREET_FILES, 'src/greet.ts': "import { x } from './missing';\nexport const greet = x;\n" });
      // ACT
      const result = check();
      // ASSERT
      expect(rules(result.findings)).toContain('unresolved');
    });

    it('fails a production import of a package no one declared', async () => {
      // ARRANGE
      await generate();
      write({ ...GREET_FILES, 'src/greet.ts': "import { x } from 'left-pad';\nexport const greet = x;\n" });
      // ACT
      const result = check();
      // ASSERT
      expect(rules(result.findings)).toContain('unlisted');
    });

    it('fails a production import of a devDependency', async () => {
      // ARRANGE
      await generate({ devDependencies: ['some-dev-tool'] });
      write({ ...GREET_FILES, 'src/greet.ts': "import { x } from 'some-dev-tool';\nexport const greet = x;\n" });
      // ACT
      const result = check();
      // ASSERT
      expect(rules(result.findings)).toContain('dev-dependency');
    });

    it('fails a source file that imports a test', async () => {
      // ARRANGE
      await generate();
      write({
        ...GREET_FILES,
        'src/greet.ts': "import { spec } from './greet.test';\nexport const greet = (): unknown => spec;\n",
      });
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(
        expect.objectContaining({ rule: 'boundary', from: 'src/greet.ts', to: 'src/greet.test.ts' }),
      );
    });

    it('fails a source file outside every zone', async () => {
      // ARRANGE
      await generate();
      write({ ...GREET_FILES, 'scripts/tool.ts': 'export const tool = 1;\n' });
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(expect.objectContaining({ rule: 'coverage', from: 'scripts/tool.ts' }));
    });
  });

  describe('zones from zoneGlobs', () => {
    const zoneGlobs: ZoneGlobs = {
      shared: { globs: ['src/shared/**'] },
      app: { globs: ['src/app/**'], allow: ['shared'] },
    };

    const layout = {
      'src/shared/clock.ts': 'export const now = 1;\n',
      'src/app/main.ts': "import { now } from '../shared/clock';\nexport const main = now;\n",
      'src/app/main.test.ts': "import { main } from './main';\nexport const spec = main;\n",
    };

    it('fails shared importing from app, because shared allows only shared', async () => {
      // ARRANGE
      await generate({ zoneGlobs });
      write({ ...layout, 'src/shared/clock.ts': "import { main } from '../app/main';\nexport const now = main;\n" });
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(
        expect.objectContaining({ rule: 'boundary', from: 'src/shared/clock.ts', to: 'src/app/main.ts' }),
      );
    });

    it('fails a new folder that no zone covers', async () => {
      // ARRANGE
      await generate({ zoneGlobs });
      write({ ...layout, 'src/extra/more.ts': 'export const more = 1;\n' });
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(expect.objectContaining({ rule: 'coverage', from: 'src/extra/more.ts' }));
    });
  });

  describe('HMOD boundaries', () => {
    const zoneGlobs: ZoneGlobs = { core: { gate: true }, app: { allow: ['core'] }, solo: {} };

    const layout = {
      'src/packages/core/index.ts':
        "export { read } from './lib/read.impure';\nexport { twice } from './lib/twice.pure';\n",
      'src/packages/core/lib/read.impure.ts':
        "import { readFileSync } from 'node:fs';\nexport const read = (path: string): string => readFileSync(path, 'utf8');\n",
      'src/packages/core/lib/twice.pure.ts': 'export const twice = (n: number): number => n * 2;\n',
      'src/packages/app/index.ts': "import { twice } from '../core';\nexport const four = twice(2);\n",
      'src/packages/solo/index.ts': 'export const solo = 1;\n',
      'src/packages/core/lib/twice.test.ts': "import { twice } from './twice.pure';\nexport const spec = twice(1);\n",
    };

    const withFile = (path: string, contents: string): Record<string, string> => ({ ...layout, [path]: contents });

    it.each(['path', 'node:path'])('fails a .pure file that imports the Node builtin %s', async (specifier) => {
      // ARRANGE
      await generate({ hmod: true, zoneGlobs });
      write(
        withFile(
          'src/packages/core/lib/twice.pure.ts',
          `import { sep } from '${specifier}';\nexport const twice = sep.length;\n`,
        ),
      );
      // ACT
      const result = check();
      // ASSERT
      expect(rules(result.findings)).toContain('policy');
    });

    it('fails a .pure file that imports an .impure file', async () => {
      // ARRANGE
      await generate({ hmod: true, zoneGlobs });
      write(
        withFile(
          'src/packages/core/lib/twice.pure.ts',
          "import { read } from './read.impure';\nexport const twice = read;\n",
        ),
      );
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(
        expect.objectContaining({ rule: 'boundary', from: 'src/packages/core/lib/twice.pure.ts' }),
      );
    });

    it('fails a Node builtin outside a gate Package', async () => {
      // ARRANGE
      await generate({ hmod: true, zoneGlobs });
      write(
        withFile(
          'src/packages/app/lib/disk.impure.ts',
          "import { readFileSync } from 'node:fs';\nexport const disk = readFileSync;\n",
        ),
      );
      write({
        'src/packages/app/index.ts':
          "import { twice } from '../core';\nexport { disk } from './lib/disk.impure';\nexport const four = twice(2);\n",
      });
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(expect.objectContaining({ rule: 'policy' }));
    });

    it('fails an import that skips the entry point of another Package', async () => {
      // ARRANGE
      await generate({ hmod: true, zoneGlobs });
      write(
        withFile(
          'src/packages/app/index.ts',
          "import { twice } from '../core/lib/twice.pure';\nexport const four = twice(2);\n",
        ),
      );
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(
        expect.objectContaining({ rule: 'boundary', to: 'src/packages/core/lib/twice.pure.ts' }),
      );
    });

    it('fails an import of a direction the zoneGlobs do not allow', async () => {
      // ARRANGE
      await generate({ hmod: true, zoneGlobs });
      write(
        withFile('src/packages/solo/index.ts', "import { twice } from '../core';\nexport const solo = twice(1);\n"),
      );
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(
        expect.objectContaining({ rule: 'boundary', from: 'src/packages/solo/index.ts' }),
      );
    });

    it('fails any import of a tests/ folder', async () => {
      // ARRANGE
      await generate({ hmod: true, zoneGlobs });
      write(
        withFile(
          'src/packages/core/tests/flow.test.ts',
          "import { twice } from '../index';\nexport const flow = twice(1);\n",
        ),
      );
      write({
        'src/packages/core/lib/twice.test.ts':
          "import { flow } from '../tests/flow.test';\nimport { twice } from './twice.pure';\nexport const spec = [flow, twice];\n",
      });
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(
        expect.objectContaining({ rule: 'boundary', to: 'src/packages/core/tests/flow.test.ts' }),
      );
    });

    it('fails a source file outside every Package', async () => {
      // ARRANGE
      await generate({ hmod: true, zoneGlobs });
      write(withFile('src/loose.ts', 'export const loose = 1;\n'));
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(expect.objectContaining({ rule: 'coverage', from: 'src/loose.ts' }));
    });

    it('fails a .types file that imports a value', async () => {
      // ARRANGE
      await generate({ hmod: true, zoneGlobs });
      write(
        withFile(
          'src/packages/core/lib/shape.types.ts',
          "import { twice } from './twice.pure';\nexport type Shape = typeof twice;\n",
        ),
      );
      write({
        'src/packages/core/index.ts': `${layout['src/packages/core/index.ts']}export type { Shape } from './lib/shape.types';\n`,
      });
      // ACT
      const result = check();
      // ASSERT
      expect(result.findings).toContainEqual(
        expect.objectContaining({ rule: 'boundary', from: 'src/packages/core/lib/shape.types.ts' }),
      );
    });
  });
});

describe('edge cases', () => {
  describe('base rules without HMOD', () => {
    it('passes a source file in a nested folder of the default zone', async () => {
      // ARRANGE
      await generate();
      write({
        ...GREET_FILES,
        'src/deep/er/shout.ts':
          "import { greet } from '../../greet';\nexport const shout = greet('you').toUpperCase();\n",
        'src/deep/er/shout.test.ts': "import { shout } from './shout';\nexport const spec = shout;\n",
      });
      // ACT
      const result = check();
      // ASSERT
      expect(result).toEqual({ exitCode: 0, findings: [] });
    });
  });
});
