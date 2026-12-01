import { multiselect } from '@clack/prompts';
import { join, posix } from 'node:path';
import { type BundleAdr, readBundleAdrs, resolveBundleRoot } from '../../bundle';
import { type BundleManifest, domainsOf, MANIFEST_FILE, readManifest, selectPacks } from '../../manifest';
import { orExit } from '../../prompt-util';
import type { Action, ArchgateChoice, Ctx, Integration } from '../../types';
import { ARCHGATE_DEP, claudeSettingsLocal } from './template';

/**
 * The harness ADRs a selection installs, in install order: every required pack
 * plus the chosen optional packs of the bundle manifest. Reads the CLI's own
 * asset (read-only), so it is safe at plan and preview time. Other Integrations
 * use it to name the installed ADRs (for example CODING_STANDARDS.md).
 */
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

/** Real `.claude/rules/<doc lowercased>` links, only for ADRs with a non-empty `paths:` (HADR-005). */
function linkActions(adrs: BundleAdr[]): Action[] {
  return adrs
    .filter((adr) => adr.scoped)
    .map((adr) => ({
      kind: 'symlink',
      path: posix.join('.claude/rules', adr.doc.toLowerCase()),
      target: posix.join('..', '..', '.archgate', 'adrs', adr.doc),
    }));
}

/** The policy apply uses to delete harness ADRs the manifest dropped or renamed. */
function retireAction(bundleRoot: string, manifest: BundleManifest): Action {
  const keep = readBundleAdrs(bundleRoot, manifest.packs).map((adr) => adr.doc.replace(/\.md$/, ''));
  return {
    kind: 'retireAdrs',
    policy: { keep, reservedPrefixes: Object.values(manifest.domains), legacy: manifest.retired },
  };
}

/**
 * archgate Integration — deterministic direct-write of the harness ADR bundle
 * (ADR-0005 v4, ADR-0010). It installs the pinned archgate, deletes retired
 * harness ADRs, copies the selected packs (each ADR's `.md` and rules pair), the
 * supporting files and the bundle manifest into `.archgate/`, links each scoped
 * ADR into `.claude/rules/`, and merges the reserved `H*` domains and the
 * detected base branch into `.archgate/config.json`. The bundle is Tool-owned:
 * overwritten on every run.
 */
export const archgate: Integration = {
  id: 'archgate',
  label: 'archgate — deterministic ADR governance',
  devDependencies: [ARCHGATE_DEP],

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
      { kind: 'writeFile', path: '.claude/settings.local.json', contents: claudeSettingsLocal(), overwrite: false },
    ];
  },
};
