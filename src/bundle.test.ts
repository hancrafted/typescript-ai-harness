import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  adrMembers,
  captureBundle,
  projectRootOf,
  readBundleAdrs,
  resolveBundleRoot,
  selectBundleRoot,
} from './bundle';
import { MANIFEST_FILE } from './manifest';

const MANIFEST = {
  domains: { 'harness-adr': 'HADR', 'harness-dep': 'HDEP' },
  packs: [{ id: 'core', label: 'Core', optional: false, adrs: ['HADR-001', 'HDEP-001'] }],
  retired: [],
  supportingFiles: ['support.d.ts'],
};

const adr = (id: string, title: string, paths: string) =>
  `---\ntype: adr\nid: ${id}\ntitle: '${title}'\nfiles: ['src/**']\npaths: ${paths}\n---\n# ${title}\n`;

function seedCanonical(root: string): void {
  mkdirSync(join(root, 'adrs'), { recursive: true });
  writeFileSync(join(root, 'adrs', 'HADR-001-content.md'), adr('HADR-001', 'ADR Content', "['**/*.md']"));
  writeFileSync(join(root, 'adrs', 'HADR-001-content.rules.ts'), 'export default {};');
  writeFileSync(join(root, 'adrs', 'HADR-001-content.rules.test.ts'), "test('x', () => {});");
  writeFileSync(join(root, 'adrs', 'HDEP-001-admission-bar.md'), adr('HDEP-001', 'Admission Bar', '[]'));
  writeFileSync(join(root, 'adrs', 'HADR-999-stray.md'), 'not in the manifest');
  writeFileSync(join(root, 'support.d.ts'), 'declare const x: number;');
  writeFileSync(join(root, MANIFEST_FILE), JSON.stringify(MANIFEST));
}

describe('success cases', () => {
  describe('projectRootOf', () => {
    it('returns the directory two levels above the module (which sits one level under the root)', () => {
      // ARRANGE
      // ACT
      const actual = projectRootOf('file:///repo/src/bundle.ts');
      // ASSERT
      expect(actual).toBe('/repo');
      expect(projectRootOf('file:///pkg/dist/cli.mjs')).toBe('/pkg');
    });
  });

  describe('resolveBundleRoot — resolves the committed asset in dev, self-apply, and published installs alike', () => {
    it('returns a real assets/core-bundle root that actually holds the adrs/ tree', () => {
      // ARRANGE
      // ACT
      const root = resolveBundleRoot();
      // ASSERT
      expect(root.endsWith(join('assets', 'core-bundle'))).toBe(true);
      expect(existsSync(join(root, 'adrs'))).toBe(true);
    });
  });

  describe('adrMembers', () => {
    const listing = [
      'HADR-001-content.md',
      'HADR-001-content.rules.ts',
      'HADR-001-content.rules.test.ts',
      'HDEP-001-admission-bar.md',
    ];

    it('returns the .md and the rules pair for an ADR with rules', () => {
      // ARRANGE
      // ACT
      const actual = adrMembers('HADR-001', listing);
      // ASSERT
      expect(actual).toEqual(['HADR-001-content.md', 'HADR-001-content.rules.ts', 'HADR-001-content.rules.test.ts']);
    });

    it('does not confuse a prefix neighbour (HADR-001 vs HADR-0010)', () => {
      // ARRANGE
      // ACT
      const actual = adrMembers('HADR-001', [...listing, 'HADR-0010-other.md']);
      // ASSERT
      expect(actual).toHaveLength(3);
    });
  });

  describe('readBundleAdrs', () => {
    let root: string;

    beforeEach(() => {
      root = mkdtempSync(join(tmpdir(), 'harness-layout-'));
      seedCanonical(root);
    });

    afterEach(() => {
      rmSync(root, { recursive: true, force: true });
    });

    it('enumerates the manifest ADRs with title, files and whether paths: scopes them', () => {
      // ARRANGE
      // ACT
      const adrs = readBundleAdrs(root, MANIFEST.packs);

      // ASSERT
      expect(adrs).toEqual([
        {
          id: 'HADR-001',
          title: 'ADR Content',
          pack: 'core',
          doc: 'HADR-001-content.md',
          files: ['adrs/HADR-001-content.md', 'adrs/HADR-001-content.rules.ts', 'adrs/HADR-001-content.rules.test.ts'],
          scoped: true,
        },
        {
          id: 'HDEP-001',
          title: 'Admission Bar',
          pack: 'core',
          doc: 'HDEP-001-admission-bar.md',
          files: ['adrs/HDEP-001-admission-bar.md'],
          scoped: false,
        },
      ]);
    });
  });

  describe('captureBundle — stages a byte-faithful, Tool-owned mirror', () => {
    let canonical: string;

    let assetRoot: string;

    beforeEach(() => {
      canonical = mkdtempSync(join(tmpdir(), 'harness-canonical-'));
      assetRoot = mkdtempSync(join(tmpdir(), 'harness-asset-'));
      seedCanonical(canonical);
    });

    afterEach(() => {
      rmSync(canonical, { recursive: true, force: true });
      rmSync(assetRoot, { recursive: true, force: true });
    });

    it('copies the manifest ADRs, the supporting files and the manifest, byte for byte', () => {
      // ARRANGE
      // ACT
      const written = captureBundle({ canonical, assetRoot });

      // ASSERT
      expect(written).toEqual([
        'adrs/HADR-001-content.md',
        'adrs/HADR-001-content.rules.ts',
        'adrs/HADR-001-content.rules.test.ts',
        'adrs/HDEP-001-admission-bar.md',
        'support.d.ts',
        MANIFEST_FILE,
      ]);
      expect(readFileSync(join(assetRoot, 'support.d.ts'), 'utf8')).toBe('declare const x: number;');
      expect(existsSync(join(assetRoot, 'adrs', 'HADR-999-stray.md'))).toBe(false);
    });

    it('is a full rebuild: a stale file left in the asset from a prior capture is gone', () => {
      // ARRANGE
      mkdirSync(join(assetRoot, 'adrs'), { recursive: true });
      writeFileSync(join(assetRoot, 'adrs', 'HADR-009-dropped.md'), 'removed from the manifest');

      // ACT
      captureBundle({ canonical, assetRoot });

      // ASSERT
      expect(existsSync(join(assetRoot, 'adrs', 'HADR-009-dropped.md'))).toBe(false);
    });
  });
});

describe('failure cases', () => {
  describe('adrMembers', () => {
    const listing = [
      'HADR-001-content.md',
      'HADR-001-content.rules.ts',
      'HADR-001-content.rules.test.ts',
      'HDEP-001-admission-bar.md',
    ];

    it('throws on a half rules pair or a missing .md', () => {
      // ARRANGE
      // ACT
      const actual = () => adrMembers('HADR-001', ['HADR-001-content.md', 'HADR-001-content.rules.ts']);
      // ASSERT
      expect(actual).toThrow(/HADR-001/);
      expect(() => adrMembers('HADR-404', listing)).toThrow(/HADR-404/);
    });
  });

  describe('captureBundle — stages a byte-faithful, Tool-owned mirror', () => {
    let canonical: string;

    let assetRoot: string;

    beforeEach(() => {
      canonical = mkdtempSync(join(tmpdir(), 'harness-canonical-'));
      assetRoot = mkdtempSync(join(tmpdir(), 'harness-asset-'));
      seedCanonical(canonical);
    });

    afterEach(() => {
      rmSync(canonical, { recursive: true, force: true });
      rmSync(assetRoot, { recursive: true, force: true });
    });

    it('aborts on a half-authored ADR', () => {
      // ARRANGE
      rmSync(join(canonical, 'adrs', 'HADR-001-content.rules.test.ts'));

      // ACT
      const actual = () => captureBundle({ canonical, assetRoot });
      // ASSERT
      expect(actual).toThrow(/HADR-001/);
    });
  });
});

describe('edge cases', () => {
  describe('selectBundleRoot — always the committed asset (#48 always-overwrite)', () => {
    it('returns the assets/core-bundle root and never probes the filesystem, so a live .archgate/ is never chosen (dev, self-apply, published install alike)', () => {
      // ARRANGE
      // ACT
      const root = '/proj';
      // ASSERT
      expect(selectBundleRoot(root)).toBe(join(root, 'assets', 'core-bundle'));
    });
  });

  describe('adrMembers', () => {
    const listing = [
      'HADR-001-content.md',
      'HADR-001-content.rules.ts',
      'HADR-001-content.rules.test.ts',
      'HDEP-001-admission-bar.md',
    ];

    it('returns only the .md for an ADR without rules', () => {
      // ARRANGE
      // ACT
      const actual = adrMembers('HDEP-001', listing);
      // ASSERT
      expect(actual).toEqual(['HDEP-001-admission-bar.md']);
    });
  });
});
