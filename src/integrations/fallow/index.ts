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

const boundariesScript = (hmod: boolean): string =>
  hmod ? `${CHECK} && ${CHECK} --config ${CLASSIFIER_CONFIG_FILE}` : CHECK;

function hmodActions(zoneGlobs: ZoneGlobs | undefined, ignores: string[]): Action[] {
  return [
    { kind: 'writeFile', path: RULE_PACK_FILE, contents: hmodRulePack(zoneGlobs), overwrite: true },
    { kind: 'writeFile', path: CLASSIFIER_CONFIG_FILE, contents: classifierConfig(ignores), overwrite: true },
  ];
}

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
