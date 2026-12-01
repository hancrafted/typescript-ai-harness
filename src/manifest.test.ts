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

describe('parseManifest', () => {
  it('accepts a well-formed manifest', () => {
    expect(parseManifest(valid)).toEqual(valid);
  });

  it.each([
    ['a non-object', 'nope', /JSON object/],
    ['no packs', { ...valid, packs: [] }, /packs/],
    ['an ADR outside the reserved domains', { ...valid, packs: [{ ...valid.packs[0], adrs: ['GEN-001'] }] }, /GEN-001/],
    ['a duplicate ADR', { ...valid, packs: [valid.packs[0], { ...valid.packs[1], adrs: ['HADR-001'] }] }, /twice/],
    ['a duplicate pack id', { ...valid, packs: [valid.packs[0], { ...valid.packs[1], id: 'core' }] }, /twice/],
    ['a bad retired list', { ...valid, retired: 'GEN-001-adr' }, /retired/],
  ])('rejects %s', (_label, raw, error) => {
    expect(() => parseManifest(raw)).toThrow(error);
  });
});

describe('selectPacks and domainsOf', () => {
  const manifest = parseManifest(valid);

  it('installs only the required packs by default, with only their domains', () => {
    const packs = selectPacks(manifest);
    expect(packs.map((pack) => pack.id)).toEqual(['core']);
    expect(domainsOf(manifest, packs)).toEqual({ 'harness-adr': 'HADR' });
  });

  it('adds a chosen optional pack and registers its domain', () => {
    const packs = selectPacks(manifest, ['hmod']);
    expect(packs.map((pack) => pack.id)).toEqual(['core', 'hmod']);
    expect(domainsOf(manifest, packs)).toEqual({ 'harness-adr': 'HADR', 'harness-module': 'HMOD' });
  });

  it('refuses an unknown or a required pack id as a choice', () => {
    expect(() => selectPacks(manifest, ['nope'])).toThrow(/nope/);
    expect(() => selectPacks(manifest, ['core'])).toThrow(/core/);
  });
});

describe('retiredAdrFiles', () => {
  const policy = { keep: ['HADR-001-content'], reservedPrefixes: ['HADR', 'HMOD'], legacy: ['GEN-001-adr'] };

  it('retires every member of a dropped harness ADR and keeps the shipped one', () => {
    const listing = [
      'HADR-001-content.md',
      'HADR-001-content.rules.ts',
      'HADR-009-dropped.md',
      'HADR-009-dropped.rules.ts',
      'HADR-009-dropped.rules.test.ts',
    ];
    expect(retiredAdrFiles(listing, policy)).toEqual([
      'HADR-009-dropped.md',
      'HADR-009-dropped.rules.ts',
      'HADR-009-dropped.rules.test.ts',
    ]);
  });

  it('retires a renamed harness ADR (same id, old slug)', () => {
    expect(retiredAdrFiles(['HADR-001-old-name.md'], policy)).toEqual(['HADR-001-old-name.md']);
  });

  it('never touches user ADRs or other files, and retires legacy stems by full name only', () => {
    const listing = ['GEN-001-adr.md', 'GEN-001-mine.md', 'ARCH-004-layers.md', 'README.md', '.DS_Store'];
    expect(retiredAdrFiles(listing, policy)).toEqual(['GEN-001-adr.md']);
  });
});

describe('the shipped manifest', () => {
  it('parses, and every pack ADR is in a reserved H* domain', () => {
    const manifest = readManifest(resolveBundleRoot());
    expect(Object.values(manifest.domains)).toEqual(['HADR', 'HCODE', 'HDEP', 'HTEST', 'HMOD']);
    expect(manifest.packs.filter((pack) => pack.optional).map((pack) => pack.id)).toEqual(['hmod']);
  });
});
