import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type BundlePack, MANIFEST_FILE, readManifest } from './manifest';

/**
 * The Core governance bundle (ADR-0010): the harness ADRs + supporting files
 * that the CLI installs into a Target, listed by the bundle manifest
 * (`harness-bundle.json`). This module owns where those files are read from at
 * run time ({@link resolveBundleRoot}), what one ADR consists of
 * ({@link readBundleAdrs}) and how the canonical `.archgate/` is staged into the
 * committed asset ({@link captureBundle}).
 */

/** Bundle-root-relative subdir holding the ADR files, shared by canonical and asset. */
const ADRS_DIR = 'adrs';

/** The bundle root for a project root: always the committed `assets/core-bundle/` asset (#48). */
export function selectBundleRoot(projectRoot: string): string {
  return join(projectRoot, 'assets', 'core-bundle');
}

/**
 * The project/package root for a module that sits one level beneath it — `src/`
 * in dev (tsx), `dist/` once bundled, or `scripts/` for the capture tool. Takes
 * the caller's own `import.meta.url` because that value resolves relative to the
 * calling module, not this one.
 */
export function projectRootOf(moduleUrl: string): string {
  return dirname(dirname(fileURLToPath(moduleUrl)));
}

/** The absolute bundle root for the running CLI: the committed `assets/core-bundle/` asset. */
export function resolveBundleRoot(): string {
  return selectBundleRoot(projectRootOf(import.meta.url));
}

/**
 * The `adrs/`-relative files of one ADR: its `<id>-<slug>.md`, plus the
 * `.rules.ts` + `.rules.test.ts` pair when the ADR has rules (HADR-004). Matches
 * on the `<id>-` prefix so `GEN-0010` is never mistaken for `GEN-001`. Throws on
 * a missing `.md` or a half pair: a half-authored ADR must fail loudly.
 */
export function adrMembers(id: string, listing: string[]): string[] {
  const mine = listing.filter((file) => file.startsWith(`${id}-`));
  const md = mine.find((file) => file.endsWith('.md'));
  const rules = mine.find((file) => file.endsWith('.rules.ts'));
  const test = mine.find((file) => file.endsWith('.rules.test.ts'));
  if (!md || Boolean(rules) !== Boolean(test)) {
    throw new Error(
      `harness ADR ${id}: expected a .md, with both or neither of .rules.ts + .rules.test.ts, under ${ADRS_DIR}/; ` +
        `found [${mine.join(', ')}]`,
    );
  }
  return rules && test ? [md, rules, test] : [md];
}

/** One harness ADR as the bundle ships it. */
export interface BundleAdr {
  id: string;
  title: string;
  /** The pack that ships it (`core`, `hmod`). */
  pack: string;
  /** `.md` basename, e.g. `HADR-001-adr-content.md`. */
  doc: string;
  /** Bundle-root-relative files (`adrs/<file>`), forward slashes. */
  files: string[];
  /** A non-empty `paths:` — the ADR gets a `.claude/rules/` link (HADR-005). */
  scoped: boolean;
}

function frontmatterValue(markdown: string, key: string): string {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1] ?? '';
  const raw = new RegExp(`^${key}[ \\t]*:[ \\t]*(.*)$`, 'm').exec(frontmatter)?.[1] ?? '';
  return raw.trim().replace(/^["']|["']$/g, '');
}

/**
 * Resolve the ADRs of `packs` against a bundle root, in pack then manifest
 * order. Enumerates from the manifest, never by globbing `adrs/`, so a
 * half-finished ADR in the tree cannot leak into a release or an install.
 */
export function readBundleAdrs(bundleRoot: string, packs: BundlePack[]): BundleAdr[] {
  const listing = readdirSync(join(bundleRoot, ADRS_DIR));
  return packs.flatMap((pack) =>
    pack.adrs.map((id) => {
      const members = adrMembers(id, listing);
      const markdown = readFileSync(join(bundleRoot, ADRS_DIR, members[0]), 'utf8');
      const paths = frontmatterValue(markdown, 'paths');
      return {
        id,
        title: frontmatterValue(markdown, 'title'),
        pack: pack.id,
        doc: members[0],
        files: members.map((file) => posix.join(ADRS_DIR, file)),
        scoped: paths !== '' && !/^\[\s*\]$/.test(paths),
      };
    }),
  );
}

export interface CaptureOpts {
  /** The canonical governed source root — `.archgate/`. */
  canonical: string;
  /** The committed asset root the bundle is staged into — `assets/core-bundle/`. */
  assetRoot: string;
}

/**
 * Stage the bundle from `canonical` into `assetRoot`, returning the
 * bundle-relative paths written: every ADR of every pack, the supporting files
 * and the manifest. The asset is Tool-owned: it is wiped first, so an ADR dropped
 * from the manifest leaves no stale file, and each file is a byte copy of its
 * canonical source (the CI freshness guard diffs the two).
 */
export function captureBundle(opts: CaptureOpts): string[] {
  const { canonical, assetRoot } = opts;
  const manifest = readManifest(canonical);
  const adrFiles = readBundleAdrs(canonical, manifest.packs).flatMap((adr) => adr.files);
  const files = [...adrFiles, ...manifest.supportingFiles, MANIFEST_FILE];
  rmSync(assetRoot, { recursive: true, force: true });
  for (const relative of files) copyOne(canonical, assetRoot, relative);
  return files;
}

function copyOne(canonical: string, assetRoot: string, relative: string): void {
  const dest = join(assetRoot, relative);
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(join(canonical, relative), dest);
}
