import { builtinModules } from 'node:module';

import type { ZoneGlobs } from '../../facts';
import { formatJson } from '../../json-format';
import type { IntegrationId, JsonObject } from '../../types';
import { HARNESS_IGNORES } from '../oxlint/template';
import { classifierModel, TEST_GLOBS, zoneModel } from './zones';

/** fallow and its `minimumVersion` guard move together (spike #93, `docs/decision-records/0001`). */
export const FALLOW_VERSION = '3.51.0';

export const RULE_PACK_FILE = 'harness-hmod.rulepack.json';
export const CLASSIFIER_CONFIG_FILE = '.fallowrc.classifiers.json';
const TOOL_IGNORES = ['node_modules/**', 'dist/**', 'coverage/**'];

/** What knip already reports; one tool owns each finding, so fallow stays out of these. */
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

/** HDEP-003 §1 base rules, and HMOD policy rules when a rule pack is present. */
const BASE_RULES = [
  'circular-dependencies',
  'unused-files',
  'unresolved-imports',
  'unlisted-dependencies',
  'dev-dependencies-in-production',
  'boundary-violation',
];

/** Root tool configs (`vitest.config.ts`, `tsup.config.ts`) are not source of any zone. */
const UNZONED_ROOT_FILES = ['*.config.{ts,mts,cts,js,mjs,cjs}'];

const PACKAGE_ENTRIES = 'src/packages/*/*.{ts,tsx,mts,cts}';

const ALL_OFF = [...KNIP_OWNED, ...BASE_RULES.filter((rule) => rule !== 'boundary-violation')];

const severities = (names: string[], severity: string): [string, string][] => names.map((name) => [name, severity]);

/** Files no zone owns: agent state, build output, and the governance workspace that `archgate check` reads. */
export function ignoredPaths(selected: IntegrationId[]): string[] {
  const archgate = selected.includes('archgate') ? ['.archgate/**'] : [];
  return [...HARNESS_IGNORES, ...TOOL_IGNORES, ...archgate];
}

/**
 * `.fallowrc.json` (HDEP-003): the base rules at `error`, strict zone coverage,
 * and the zones and their allowlists derived from `zoneGlobs`. With HMOD it
 * also loads the generated rule pack. Tool-owned: regenerate, do not edit.
 */
export function fallowConfig(zoneGlobs: ZoneGlobs | undefined, hmod: boolean, ignores: string[]): string {
  const model = zoneModel(zoneGlobs, hmod);
  const config: JsonObject = {
    $schema: './node_modules/fallow/schema.json',
    minimumVersion: FALLOW_VERSION,
    entry: [...(hmod ? [PACKAGE_ENTRIES] : []), ...TEST_GLOBS, 'vitest.slow.config.ts', 'vitest.mutation.config.ts'],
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

/**
 * `.fallowrc.classifiers.json`, the second HMOD pass (HMOD-003, HMOD-004 §3,
 * HDEP-003 §1.5): the classifier zones. It reports boundaries only; the base
 * rules already ran in the first pass.
 */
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

/** Every Node builtin, bare and `node:`-prefixed: the pack does not accept a `node:*` glob. */
function builtinSpecifiers(): string[] {
  const names = builtinModules.map((name) => name.replace(/^node:/, '').split('/')[0] ?? '');
  const unique = [...new Set(names.filter((name) => name && !name.startsWith('_')))].sort();
  return unique.flatMap((name) => [name, `node:${name}`]);
}

/**
 * The HMOD rule pack (HMOD-004 §3.1, HMOD-006 §3): no Node builtin in a
 * `.pure` file, and none outside a gate Package.
 */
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
