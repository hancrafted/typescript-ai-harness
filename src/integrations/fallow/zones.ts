import type { ZoneGlobs, ZoneSpec } from '../../facts';
import type { JsonObject } from '../../types';

export interface Zone extends JsonObject {
  name: string;
  patterns: string[];
  /** Only these files are importable from another zone; empty means every file is. */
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
  /** HMOD only: the Packages (zones) that MUST NOT import a Node builtin: every Package that is not a gate. */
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

/** Without `zoneGlobs`, all of `src/` is one zone that imports only itself. */
export const DEFAULT_ZONE_GLOBS: ZoneGlobs = { source: { globs: ['src/**'], allow: [] } };

export const TEST_ZONE = 'tests';
export const TEST_GLOBS = ['**/*.test.{ts,tsx,mts,cts}', '**/*.spec.{ts,tsx,mts,cts}'];

const EXT = '{ts,tsx,mts,cts}';
const CLASSIFIERS = ['pure', 'impure', 'types'] as const;

const orEmpty = (list: string[] | undefined): string[] => list ?? [];

function plainRule(name: string, spec: ZoneSpec): ZoneRule {
  return ruleOf(name, [name, ...orEmpty(spec.allow)], orEmpty(spec.allowTypeOnly));
}

/** Zones in first-match order: `tests` first, so a source zone never swallows a test file. */
function plainModel(zoneGlobs: ZoneGlobs): ZoneModel {
  const names = Object.keys(zoneGlobs);
  const zones = [zoneOf(TEST_ZONE, TEST_GLOBS), ...names.map((name) => zoneOf(name, orEmpty(zoneGlobs[name]?.globs)))];
  const rules = [ruleOf(TEST_ZONE, names), ...names.map((name) => plainRule(name, zoneGlobs[name] ?? {}))];
  return { zones, rules, noBuiltinZones: [] };
}

/**
 * HMOD pass 1, Package boundaries (HMOD-006 §1, §2): one zone per Package (the
 * keys of `zoneGlobs`) whose only public files are its root entry points, so
 * another Package imports an entry point and nothing deeper, even through a
 * barrel. The `tests/` folder of a Package is its own zone that no zone allows.
 * Colocated tests sit in the Package zone and may import their private subject.
 */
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

/**
 * HMOD pass 2, classifiers (HMOD-003, HMOD-004 §3, HDEP-003 §1.5): one global
 * zone per classifier, so `pure` never reaches `impure`, `types` imports only
 * types, and no source file imports a test. A separate pass because a file
 * belongs to one zone only, and pass 1 already uses the zones for Packages.
 */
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

/** The zone model of a Target: defaults when the project names none, Package zones with HMOD. */
export function zoneModel(zoneGlobs: ZoneGlobs | undefined, hmod: boolean): ZoneModel {
  const given = zoneGlobs && Object.keys(zoneGlobs).length ? zoneGlobs : undefined;
  if (hmod) return packageModel(given ?? {});
  return plainModel(given ?? DEFAULT_ZONE_GLOBS);
}
