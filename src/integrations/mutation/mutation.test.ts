import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Detector } from '../../facts';
import { run } from '../../run';
import type { Exec, IntegrationId } from '../../types';

const detect: Detector = async () => ({
  defaultBranch: 'main',
  packageManager: 'npm',
  host: 'github',
  apiDependentTools: [],
  existing: [],
});

let cwd: string;

let installs: string[][];

const exec: Exec = async (command, args) => {
  if (command === 'npm') installs.push(args);
};

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-mutation-int-'));
  installs = [];
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const generate = (integrations: IntegrationId[]): Promise<unknown> =>
  run({ integrations }, { cwd, exec, yes: true, detect });

const scripts = (): Record<string, string> =>
  (JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8')) as { scripts: Record<string, string> }).scripts;

describe('success cases', () => {
  describe('mutation integration', () => {
    it('adds the test:mutation script that runs the mutation subcommand', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['vitest', 'mutation'];
      // ACT
      await generate(integrations);
      // ASSERT
      expect(scripts()['test:mutation']).toBe('typescript-ai-harness mutation');
    });

    it('installs fallow and its type-aware companion at one version, with vite direct', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['vitest', 'mutation'];
      // ACT
      await generate(integrations);
      // ASSERT
      const specs = installs.flat();
      const fallow = specs.find((spec) => spec.startsWith('fallow@'));
      expect(fallow).toBeDefined();
      expect(specs).toContain(`fallow-type-aware@${(fallow ?? '').split('@')[1]}`);
      expect(specs).toContain('vite');
    });

    it('writes the mutation runner config on top of the fast config', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['vitest', 'mutation'];
      // ACT
      await generate(integrations);
      // ASSERT
      const config = readFileSync(join(cwd, 'vitest.mutation.config.ts'), 'utf8');
      expect(config).toContain("from './vitest.config'");
      expect(config).toContain('testTimeout');
    });

    it('ignores the fallow cache folder in git', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['vitest', 'mutation'];
      // ACT
      await generate(integrations);
      // ASSERT
      expect(readFileSync(join(cwd, '.gitignore'), 'utf8')).toContain('.fallow/');
    });
  });
});

describe('failure cases', () => {
  describe('mutation integration', () => {
    it('adds no script when mutation is not selected', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['vitest'];
      // ACT
      await generate(integrations);
      // ASSERT
      expect(scripts()['test:mutation']).toBeUndefined();
    });
  });
});

describe('edge cases', () => {
  describe('mutation integration', () => {
    it('writes no runner config when vitest is not selected', async () => {
      // ARRANGE
      const integrations: IntegrationId[] = ['mutation'];
      // ACT
      await generate(integrations);
      // ASSERT
      expect(existsSync(join(cwd, 'vitest.mutation.config.ts'))).toBe(false);
    });
  });
});
