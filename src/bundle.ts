import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type BundlePack, MANIFEST_FILE, readManifest, selectPacks } from './manifest';

const ADRS_DIR = 'adrs';

export function selectBundleRoot(projectRoot: string): string {
  return join(projectRoot, 'assets', 'core-bundle');
}

export function projectRootOf(moduleUrl: string): string {
  return dirname(dirname(fileURLToPath(moduleUrl)));
}

export function resolveBundleRoot(): string {
  return selectBundleRoot(projectRootOf(import.meta.url));
}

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

export interface BundleAdr {
  id: string;
  title: string;
  pack: string;
  doc: string;
  files: string[];
  scoped: boolean;
}

function frontmatterValue(markdown: string, key: string): string {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1] ?? '';
  const raw = new RegExp(`^${key}[ \\t]*:[ \\t]*(.*)$`, 'm').exec(frontmatter)?.[1] ?? '';
  return raw.trim().replace(/^["']|["']$/g, '');
}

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
  canonical: string;
  assetRoot: string;
}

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

export function harnessAdrs(packs: string[] = []): BundleAdr[] {
  const bundleRoot = resolveBundleRoot();
  return readBundleAdrs(bundleRoot, selectPacks(readManifest(bundleRoot), packs));
}
