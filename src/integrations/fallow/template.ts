import { builtinModules } from 'node:module';

import type { ZoneGlobs } from '../../facts';
import { formatJson } from '../../json-format';
import type { IntegrationId, JsonObject } from '../../types';
import { HARNESS_IGNORES } from '../oxlint/template';
import { classifierModel, TEST_GLOBS, zoneModel } from './zones';

export const FALLOW_VERSION = '3.51.0';

export const RULE_PACK_FILE = 'harness-hmod.rulepack.json';
export const CLASSIFIER_CONFIG_FILE = '.fallowrc.classifiers.json';
const TOOL_IGNORES = ['node_modules/**', 'dist/**', 'coverage/**'];

const KNIP_OWNED = [
  'unused-exports',
  'unused-types',
  'unused-dependencies',
  'unused-dev-dependencies',
  'unused-optional-dependencies',
  'unused-enum-members',
  'unused-class-members',
  'duplicate-exports',
];

const BASE_RULES = [
  'circular-dependencies',
  'unused-files',
  'unresolved-imports',
  'unlisted-dependencies',
  'dev-dependencies-in-production',
  'boundary-violation',
];

const UNZONED_ROOT_FILES = ['*.config.{ts,mts,cts,js,mjs,cjs}', 'vitest.setup.ts'];

const PACKAGE_ENTRIES = 'src/packages/*/*.{ts,tsx,mts,cts}';

const ALL_OFF = [...KNIP_OWNED, ...BASE_RULES.filter((rule) => rule !== 'boundary-violation')];

const severities = (names: string[], severity: string): [string, string][] => names.map((name) => [name, severity]);

export function ignoredPaths(selected: IntegrationId[]): string[] {
  const archgate = selected.includes('archgate') ? ['.archgate/**'] : [];
  return [...HARNESS_IGNORES, ...TOOL_IGNORES, ...archgate];
}

export function fallowConfig(zoneGlobs: ZoneGlobs | undefined, hmod: boolean, ignores: string[]): string {
  const model = zoneModel(zoneGlobs, hmod);
  const config: JsonObject = {
    $schema: './node_modules/fallow/schema.json',
    minimumVersion: FALLOW_VERSION,
    entry: [
      ...(hmod ? [PACKAGE_ENTRIES] : []),
      ...TEST_GLOBS,
      'vitest.slow.config.ts',
      'vitest.build.config.ts',
      'vitest.mutation.config.ts',
    ],
    ignorePatterns: ignores,
    rules: Object.fromEntries([
      ...severities(KNIP_OWNED, 'off'),
      ...severities(BASE_RULES, 'error'),
      ...(hmod ? [['policy-violation', 'error']] : []),
    ]),
    boundaries: {
      zones: model.zones,
      rules: model.rules,
      coverage: { requireAllFiles: true, allowUnmatched: UNZONED_ROOT_FILES },
    },
    ...(hmod ? { rulePacks: [`./${RULE_PACK_FILE}`] } : {}),
  };
  return formatJson(config);
}

export function classifierConfig(ignores: string[]): string {
  const model = classifierModel();
  const config: JsonObject = {
    $schema: './node_modules/fallow/schema.json',
    minimumVersion: FALLOW_VERSION,
    entry: [PACKAGE_ENTRIES, ...TEST_GLOBS],
    ignorePatterns: ignores,
    rules: Object.fromEntries([...severities(ALL_OFF, 'off'), ['boundary-violation', 'error']]),
    boundaries: { zones: model.zones, rules: model.rules },
  };
  return formatJson(config);
}

function builtinSpecifiers(): string[] {
  const names = builtinModules.map((name) => name.replace(/^node:/, '').split('/')[0] ?? '');
  const unique = [...new Set(names.filter((name) => name && !name.startsWith('_')))].sort();
  return unique.flatMap((name) => [name, `node:${name}`]);
}

export function hmodRulePack(zoneGlobs: ZoneGlobs | undefined): string {
  const { noBuiltinZones } = zoneModel(zoneGlobs, true);
  const specifiers = builtinSpecifiers();
  const rules: JsonObject[] = [
    {
      id: 'hmod-pure-no-builtins',
      kind: 'banned-import',
      specifiers,
      files: ['**/*.pure.{ts,tsx,mts,cts}'],
      message: 'HMOD-004: a .pure file imports no Node builtin; take the value as an argument.',
      severity: 'error',
    },
  ];
  if (noBuiltinZones.length) {
    rules.push({
      id: 'hmod-no-builtins-outside-gate',
      kind: 'banned-import',
      specifiers,
      zones: noBuiltinZones,
      exclude: TEST_GLOBS,
      message: 'HMOD-006: only a gate Package imports a Node builtin; reach it through the gate entry points.',
      severity: 'error',
    });
  }
  return formatJson({ version: 1, name: 'harness', rules });
}
