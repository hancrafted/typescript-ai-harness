import type { ZoneGlobs, ZoneSpec } from '../../facts';
import type { JsonObject } from '../../types';

export interface Zone extends JsonObject {
  name: string;
  patterns: string[];
  publicFiles: string[];
}

export interface ZoneRule extends JsonObject {
  from: string;
  allow: string[];
  allowTypeOnly: string[];
}

export interface ZoneModel {
  zones: Zone[];
  rules: ZoneRule[];
  noBuiltinZones: string[];
}

const zoneOf = (name: string, patterns: string[], publicFiles: string[] = []): Zone => ({
  name,
  patterns,
  publicFiles,
});
const ruleOf = (from: string, allow: string[], allowTypeOnly: string[] = []): ZoneRule => ({
  from,
  allow,
  allowTypeOnly,
});

export const DEFAULT_ZONE_GLOBS: ZoneGlobs = { source: { globs: ['src/**'], allow: [] } };

export const TEST_ZONE = 'tests';
export const TEST_GLOBS = ['**/*.test.{ts,tsx,mts,cts}', '**/*.spec.{ts,tsx,mts,cts}'];

const EXT = '{ts,tsx,mts,cts}';
const CLASSIFIERS = ['pure', 'impure', 'types'] as const;

const orEmpty = (list: string[] | undefined): string[] => list ?? [];

function plainRule(name: string, spec: ZoneSpec): ZoneRule {
  return ruleOf(name, [name, ...orEmpty(spec.allow)], orEmpty(spec.allowTypeOnly));
}

function plainModel(zoneGlobs: ZoneGlobs): ZoneModel {
  const names = Object.keys(zoneGlobs);
  const zones = [zoneOf(TEST_ZONE, TEST_GLOBS), ...names.map((name) => zoneOf(name, orEmpty(zoneGlobs[name]?.globs)))];
  const rules = [ruleOf(TEST_ZONE, names), ...names.map((name) => plainRule(name, zoneGlobs[name] ?? {}))];
  return { zones, rules, noBuiltinZones: [] };
}

function packageModel(zoneGlobs: ZoneGlobs): ZoneModel {
  const model: ZoneModel = { zones: [], rules: [], noBuiltinZones: [] };
  for (const [pkg, spec] of Object.entries(zoneGlobs)) {
    const root = `src/packages/${pkg}`;
    const allowed = [pkg, ...orEmpty(spec.allow)];
    model.zones.push(
      zoneOf(`${pkg}/scenarios`, [`${root}/tests/**`]),
      zoneOf(pkg, [`${root}/**`], [`${root}/*.${EXT}`]),
    );
    model.rules.push(ruleOf(`${pkg}/scenarios`, allowed), ruleOf(pkg, allowed));
    if (!spec.gate) model.noBuiltinZones.push(pkg);
  }
  return model;
}

export function classifierModel(): ZoneModel {
  const all = ['entry', 'pure', 'impure', 'types', 'tests'];
  return {
    zones: [
      zoneOf('tests', TEST_GLOBS),
      ...CLASSIFIERS.map((part) => zoneOf(part, [`src/packages/**/*.${part}.${EXT}`])),
      zoneOf('entry', [`src/packages/*/*.${EXT}`]),
    ],
    rules: [
      ruleOf('tests', all),
      ruleOf('entry', ['entry', 'pure', 'impure', 'types']),
      ruleOf('impure', ['entry', 'pure', 'impure', 'types']),
      ruleOf('pure', ['entry', 'pure', 'types']),
      ruleOf('types', ['types'], ['entry', 'pure', 'impure']),
    ],
    noBuiltinZones: [],
  };
}

export function zoneModel(zoneGlobs: ZoneGlobs | undefined, hmod: boolean): ZoneModel {
  const given = zoneGlobs && Object.keys(zoneGlobs).length ? zoneGlobs : undefined;
  if (hmod) return packageModel(given ?? {});
  return plainModel(given ?? DEFAULT_ZONE_GLOBS);
}
