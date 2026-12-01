import { describe, expect, it } from 'vitest';

import { resolveBundleRoot } from './bundle';
import { domainsOf, parseManifest, readManifest, retiredAdrFiles, selectPacks } from './manifest';

const valid = {
  domains: { 'harness-adr': 'HADR', 'harness-module': 'HMOD' },
  packs: [
    { id: 'core', label: 'Core', optional: false, adrs: ['HADR-001', 'HADR-002'] },
    { id: 'hmod', label: 'Modules', optional: true, adrs: ['HMOD-001'] },
  ],
  retired: ['GEN-001-adr'],
  supportingFiles: ['rules.d.ts'],
};

describe('success cases', () => {
  describe('parseManifest', () => {
    it('accepts a well-formed manifest', () => {
      // ARRANGE
      // ACT
      const actual = parseManifest(valid);
      // ASSERT
      expect(actual).toEqual(valid);
    });
  });

  describe('selectPacks and domainsOf', () => {
    const manifest = parseManifest(valid);

    it('adds a chosen optional pack and registers its domain', () => {
      // ARRANGE
      // ACT
      const packs = selectPacks(manifest, ['hmod']);
      // ASSERT
      expect(packs.map((pack) => pack.id)).toEqual(['core', 'hmod']);
      expect(domainsOf(manifest, packs)).toEqual({ 'harness-adr': 'HADR', 'harness-module': 'HMOD' });
    });
  });

  describe('retiredAdrFiles', () => {
    const policy = { keep: ['HADR-001-content'], reservedPrefixes: ['HADR', 'HMOD'], legacy: ['GEN-001-adr'] };

    it('retires a renamed harness ADR (same id, old slug)', () => {
      // ARRANGE
      // ACT
      const actual = retiredAdrFiles(['HADR-001-old-name.md'], policy);
      // ASSERT
      expect(actual).toEqual(['HADR-001-old-name.md']);
    });
  });

  describe('the shipped manifest', () => {
    it('parses, and every pack ADR is in a reserved H* domain', () => {
      // ARRANGE
      // ACT
      const manifest = readManifest(resolveBundleRoot());
      // ASSERT
      expect(Object.values(manifest.domains)).toEqual(['HADR', 'HCODE', 'HDEP', 'HTEST', 'HMOD']);
      expect(manifest.packs.filter((pack) => pack.optional).map((pack) => pack.id)).toEqual(['hmod']);
    });
  });
});

describe('failure cases', () => {
  describe('parseManifest', () => {
    it.each([
      ['a non-object', 'nope', /JSON object/],
      ['no packs', { ...valid, packs: [] }, /packs/],
      [
        'an ADR outside the reserved domains',
        { ...valid, packs: [{ ...valid.packs[0], adrs: ['GEN-001'] }] },
        /GEN-001/,
      ],
      ['a duplicate ADR', { ...valid, packs: [valid.packs[0], { ...valid.packs[1], adrs: ['HADR-001'] }] }, /twice/],
      ['a duplicate pack id', { ...valid, packs: [valid.packs[0], { ...valid.packs[1], id: 'core' }] }, /twice/],
      ['a bad retired list', { ...valid, retired: 'GEN-001-adr' }, /retired/],
    ])('rejects %s', (_label, raw, error) => {
      // ARRANGE
      // ACT
      const actual = () => parseManifest(raw);
      // ASSERT
      expect(actual).toThrow(error);
    });
  });

  describe('selectPacks and domainsOf', () => {
    const manifest = parseManifest(valid);

    it('refuses an unknown or a required pack id as a choice', () => {
      // ARRANGE
      // ACT
      const actual = () => selectPacks(manifest, ['nope']);
      // ASSERT
      expect(actual).toThrow(/nope/);
      expect(() => selectPacks(manifest, ['core'])).toThrow(/core/);
    });
  });
});

describe('edge cases', () => {
  describe('selectPacks and domainsOf', () => {
    const manifest = parseManifest(valid);

    it('installs only the required packs by default, with only their domains', () => {
      // ARRANGE
      // ACT
      const packs = selectPacks(manifest);
      // ASSERT
      expect(packs.map((pack) => pack.id)).toEqual(['core']);
      expect(domainsOf(manifest, packs)).toEqual({ 'harness-adr': 'HADR' });
    });
  });

  describe('retiredAdrFiles', () => {
    const policy = { keep: ['HADR-001-content'], reservedPrefixes: ['HADR', 'HMOD'], legacy: ['GEN-001-adr'] };

    it('retires every member of a dropped harness ADR and keeps the shipped one', () => {
      // ARRANGE
      // ACT
      const listing = [
        'HADR-001-content.md',
        'HADR-001-content.rules.ts',
        'HADR-009-dropped.md',
        'HADR-009-dropped.rules.ts',
        'HADR-009-dropped.rules.test.ts',
      ];
      // ASSERT
      expect(retiredAdrFiles(listing, policy)).toEqual([
        'HADR-009-dropped.md',
        'HADR-009-dropped.rules.ts',
        'HADR-009-dropped.rules.test.ts',
      ]);
    });

    it('never touches user ADRs or other files, and retires legacy stems by full name only', () => {
      // ARRANGE
      // ACT
      const listing = ['GEN-001-adr.md', 'GEN-001-mine.md', 'ARCH-004-layers.md', 'README.md', '.DS_Store'];
      // ASSERT
      expect(retiredAdrFiles(listing, policy)).toEqual(['GEN-001-adr.md']);
    });
  });
});
