import type { ZoneGlobs } from '../../facts';
import type { Action, Ctx, Integration } from '../../types';
import {
  CLASSIFIER_CONFIG_FILE,
  classifierConfig,
  FALLOW_VERSION,
  fallowConfig,
  hmodRulePack,
  ignoredPaths,
  RULE_PACK_FILE,
} from './template';

const CHECK = 'fallow dead-code';

/** HMOD adds the classifier pass, a second run over its own config. */
const boundariesScript = (hmod: boolean): string =>
  hmod ? `${CHECK} && ${CHECK} --config ${CLASSIFIER_CONFIG_FILE}` : CHECK;

function hmodActions(zoneGlobs: ZoneGlobs | undefined, ignores: string[]): Action[] {
  return [
    { kind: 'writeFile', path: RULE_PACK_FILE, contents: hmodRulePack(zoneGlobs), overwrite: true },
    { kind: 'writeFile', path: CLASSIFIER_CONFIG_FILE, contents: classifierConfig(ignores), overwrite: true },
  ];
}

/**
 * fallow checks the dependency graph (HDEP-003) and, with the HMOD pack, the
 * module boundaries (HMOD-004, HMOD-005, HMOD-006). `.fallowrc.json` is derived
 * from `zoneGlobs` of `harness.config.json`; every generated file is tool-owned.
 * The `boundaries` script joins `verify`. Mutation testing joins later (#104).
 */
export const fallow: Integration = {
  id: 'fallow',
  label: 'fallow — dependency graph & module boundaries',
  devDependencies: [`fallow@${FALLOW_VERSION}`],

  plan(ctx: Ctx) {
    const hmod = ctx.packs.includes('hmod');
    const { zoneGlobs } = ctx.facts;
    const ignores = ignoredPaths(ctx.selected);
    return [
      { kind: 'installDeps', dev: [...this.devDependencies] },
      { kind: 'writeFile', path: '.fallowrc.json', contents: fallowConfig(zoneGlobs, hmod, ignores), overwrite: true },
      ...(hmod ? hmodActions(zoneGlobs, ignores) : []),
      { kind: 'appendLines', path: '.gitignore', lines: ['.fallow/'] },
      { kind: 'mergePackageJson', patch: { scripts: { boundaries: boundariesScript(hmod) } } },
    ];
  },
};
