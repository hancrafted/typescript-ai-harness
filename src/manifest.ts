import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The bundle manifest: the one list of every harness ADR, grouped in packs, plus
 * the reserved archgate domains those ADRs live in. It sits next to the ADRs
 * (`.archgate/harness-bundle.json`), is captured into the asset with them and
 * is installed into every Target, so a later run (or the update skill) can tell
 * harness ADRs from user ADRs.
 */
export const MANIFEST_FILE = 'harness-bundle.json';

export interface BundlePack {
  /** Stable pack id, used as the archgate sub-option value (`core`, `hmod`). */
  id: string;
  label: string;
  /** A required pack is always installed; an optional pack only when chosen. */
  optional: boolean;
  /** ADR ids (`HADR-001`), in install order. */
  adrs: string[];
}

export interface BundleManifest {
  /** archgate domain name to ID prefix. Every prefix is reserved for the harness. */
  domains: Record<string, string>;
  packs: BundlePack[];
  /** ADR stems (`GEN-001-adr`) the harness shipped before the reserved domains. Deleted on apply. */
  retired: string[];
  /** `.archgate/`-relative files the bundle carries beyond the ADRs. */
  supportingFiles: string[];
}

/** What apply needs to delete retired harness ADRs without listing the Target in `plan()`. */
export interface RetirePolicy {
  /** Stems (`HADR-001-adr-content`) of every ADR the current manifest ships, in any pack. */
  keep: string[];
  /** ID prefixes owned by the harness: a file with one of them and no kept stem is retired. */
  reservedPrefixes: string[];
  /** Stems retired by name, outside the reserved prefixes. */
  legacy: string[];
}

const ADR_ID = /^([A-Z][A-Z0-9]*)-\d{3}$/;
const ADR_FILE = /^(([A-Z][A-Z0-9]*)-\d{3}-[^.]+)(?:\.rules(?:\.test)?\.ts|\.md)$/;

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isStringList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string' && item.length > 0);

function fail(message: string): never {
  throw new Error(`${MANIFEST_FILE}: ${message}`);
}

function parseDomains(raw: unknown): Record<string, string> {
  if (!isObject(raw) || !Object.values(raw).every((prefix) => typeof prefix === 'string' && prefix.length > 0)) {
    fail('"domains" must map each domain name to its ID prefix');
  }
  return raw as Record<string, string>;
}

function assertReserved(adrs: string[], pack: string, prefixes: Set<string>): void {
  for (const adr of adrs) {
    const prefix = ADR_ID.exec(adr)?.[1];
    if (!prefix || !prefixes.has(prefix)) fail(`ADR "${adr}" in pack "${pack}" is not in a reserved domain`);
  }
}

function packId(raw: Record<string, unknown>): string {
  const { id, label, optional } = raw;
  if (typeof id !== 'string' || !id) fail('every pack needs an "id"');
  if (typeof label !== 'string' || typeof optional !== 'boolean') fail(`pack "${id}" needs "label" and "optional"`);
  return id;
}

function parsePack(raw: unknown, prefixes: Set<string>): BundlePack {
  if (!isObject(raw)) fail('every pack must be an object');
  const id = packId(raw);
  const { adrs } = raw;
  if (!isStringList(adrs) || adrs.length === 0) fail(`pack "${id}" needs a non-empty "adrs" list`);
  assertReserved(adrs, id, prefixes);
  return { id, label: raw.label as string, optional: raw.optional as boolean, adrs };
}

function assertUnique(values: string[], what: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) fail(`${what} "${value}" is listed twice`);
    seen.add(value);
  }
}

/** Validate an untrusted parse of the manifest; throws a pinpointed error on any malformed field. */
export function parseManifest(raw: unknown): BundleManifest {
  if (!isObject(raw)) fail('expected a JSON object');
  const domains = parseDomains(raw.domains);
  const prefixes = new Set(Object.values(domains));
  if (!Array.isArray(raw.packs) || raw.packs.length === 0) fail('"packs" must be a non-empty list');
  const packs = raw.packs.map((pack) => parsePack(pack, prefixes));
  assertUnique(
    packs.map((pack) => pack.id),
    'pack',
  );
  assertUnique(
    packs.flatMap((pack) => pack.adrs),
    'ADR',
  );
  if (!isStringList(raw.retired)) fail('"retired" must be a list of ADR stems');
  if (!isStringList(raw.supportingFiles)) fail('"supportingFiles" must be a list of paths');
  return { domains, packs, retired: raw.retired, supportingFiles: raw.supportingFiles };
}

/** Read and validate the manifest of a bundle root (the asset, or `.archgate/` at capture). */
export function readManifest(bundleRoot: string): BundleManifest {
  return parseManifest(JSON.parse(readFileSync(join(bundleRoot, MANIFEST_FILE), 'utf8')));
}

/** The packs a run installs: every required pack, then each chosen optional pack. Throws on an unknown id. */
export function selectPacks(manifest: BundleManifest, chosen: string[] = []): BundlePack[] {
  for (const id of chosen) {
    if (!manifest.packs.some((pack) => pack.optional && pack.id === id)) {
      throw new Error(`unknown optional ADR pack "${id}"`);
    }
  }
  return manifest.packs.filter((pack) => !pack.optional || chosen.includes(pack.id));
}

/** The archgate domains (name to prefix) the ADRs of `packs` use, in manifest order. */
export function domainsOf(manifest: BundleManifest, packs: BundlePack[]): Record<string, string> {
  const used = new Set(packs.flatMap((pack) => pack.adrs.map((adr) => adr.split('-')[0])));
  return Object.fromEntries(Object.entries(manifest.domains).filter(([, prefix]) => used.has(prefix)));
}

/**
 * The `.archgate/adrs/` basenames to delete: harness files whose stem the
 * manifest no longer ships (a dropped or renamed ADR in a reserved domain) and
 * the legacy stems retired by name. Every other file, user ADRs included, stays.
 */
export function retiredAdrFiles(listing: string[], policy: RetirePolicy): string[] {
  const keep = new Set(policy.keep);
  const reserved = new Set(policy.reservedPrefixes);
  const legacy = new Set(policy.legacy);
  return listing.filter((file) => {
    const match = ADR_FILE.exec(file);
    if (!match) return false;
    const [, stem, prefix] = match;
    return legacy.has(stem) || (reserved.has(prefix) && !keep.has(stem));
  });
}
