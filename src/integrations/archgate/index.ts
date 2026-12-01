import { join, posix } from 'node:path';

import { multiselect } from '@clack/prompts';

import { type BundleAdr, readBundleAdrs, resolveBundleRoot } from '../../bundle';
import { type BundleManifest, domainsOf, MANIFEST_FILE, readManifest, selectPacks } from '../../manifest';
import { orExit } from '../../prompt-util';
import type { Action, ArchgateChoice, Ctx, Integration } from '../../types';
import { ARCHGATE_DEP } from './template';

export function harnessAdrs(packs: string[] = []): BundleAdr[] {
  const bundleRoot = resolveBundleRoot();
  return readBundleAdrs(bundleRoot, selectPacks(readManifest(bundleRoot), packs));
}

function copyActions(bundleRoot: string, files: string[]): Action[] {
  return files.map((relative) => ({
    kind: 'copyAsset',
    from: join(bundleRoot, relative),
    to: posix.join('.archgate', relative),
  }));
}

function linkActions(adrs: BundleAdr[]): Action[] {
  return adrs
    .filter((adr) => adr.scoped)
    .map((adr) => ({
      kind: 'symlink',
      path: posix.join('.claude/rules', adr.doc.toLowerCase()),
      target: posix.join('..', '..', '.archgate', 'adrs', adr.doc),
    }));
}

function retireAction(bundleRoot: string, manifest: BundleManifest): Action {
  const keep = readBundleAdrs(bundleRoot, manifest.packs).map((adr) => adr.doc.replace(/\.md$/, ''));
  return {
    kind: 'retireAdrs',
    policy: { keep, reservedPrefixes: Object.values(manifest.domains), legacy: manifest.retired },
  };
}

export const archgate: Integration = {
  id: 'archgate',
  label: 'archgate — deterministic ADR governance',
  devDependencies: [ARCHGATE_DEP],

  recommended(): ArchgateChoice {
    return { packs: [] };
  },

  async promptSubOptions(): Promise<ArchgateChoice> {
    const optional = readManifest(resolveBundleRoot()).packs.filter((pack) => pack.optional);
    const packs = orExit(
      await multiselect<string>({
        message: 'archgate: optional ADR packs (space toggles, enter accepts)',
        options: optional.map((pack) => ({ value: pack.id, label: pack.label })),
        initialValues: [],
        required: false,
      }),
    );
    return { packs };
  },

  plan(ctx: Ctx, choice) {
    const bundleRoot = resolveBundleRoot();
    const manifest = readManifest(bundleRoot);
    const chosen = (choice as ArchgateChoice | undefined)?.packs;
    const packs = selectPacks(manifest, chosen);
    const adrs = harnessAdrs(chosen);
    const files = [...adrs.flatMap((adr) => adr.files), ...manifest.supportingFiles, MANIFEST_FILE];
    const config = { domains: domainsOf(manifest, packs), baseBranch: `origin/${ctx.facts.defaultBranch}` };
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      { kind: 'mergeJson', path: '.archgate/config.json', patch: config },
      retireAction(bundleRoot, manifest),
      ...copyActions(bundleRoot, files),
      ...linkActions(adrs),
    ];
  },
};
