import type { Facts } from './facts';
import { registry } from './integrations/registry';
import type { Action, Answers, Ctx, SubChoice } from './types';
import { decideTypescript } from './typescript-policy';

export const NODE_RANGE = '>=24 <25 || >=26';

/**
 * The Target's project-values file (ADR rules and the `verify` subcommand read
 * it). Seeded once from detected facts, never overwritten — the project owns it.
 */
function seedConfig(facts: Facts): string {
  // Hand-laid-out so the file is already stable under prettier / oxfmt (short arrays inline).
  return `{
  "baseBranch": ${JSON.stringify(facts.defaultBranch)},
  "sourceGlobs": ["src/**/*.ts"],
  "buildScript": null,
  "extraVerifySteps": [],
  "adrExemptions": {},
  "jsdocGlobs": [],
  "zoneGlobs": {}
}
`;
}

/**
 * Generic baseline tsconfig, written only if absent (ADR-0002). TypeScript is
 * not a selectable Integration, but `verify` runs `tsc --noEmit`, so a target
 * with no tsconfig still needs one. Bundler resolution keeps it tsx-friendly
 * and avoids forcing `.js` extensions on relative imports.
 */
const TSCONFIG = `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "noEmit": true
  },
  "include": ["src", "*.ts", "*.mts"]
}
`;

// TypeScript is baseline: `verify` runs `tsc --noEmit` and a target may have no
// tsconfig. Not a selectable Integration (ADR-0002). Version policy: typescript-policy.ts.
function typescriptActions(facts: Facts): Action[] {
  const { install, notice } = decideTypescript(facts);
  const actions: Action[] = [];
  if (install) actions.push({ kind: 'installDeps', dev: [install] });
  if (notice) actions.push({ kind: 'notice', message: notice });
  return actions;
}

/**
 * Compose the full Action[] for a selection: baseline actions first, then each
 * selected Integration's plan in registry order (which fixes emission order —
 * archgate's governance bundle before husky's `npx husky` run-command). Mutates
 * nothing in the Target and is safe to render/preview; deterministic, though
 * archgate's plan reads the CLI's *own* bundled asset (read-only) to enumerate
 * the Core bundle members (ADR-0010).
 */
export function buildPlan(answers: Answers, target: Pick<Ctx, 'cwd' | 'facts' | 'yes'>): Action[] {
  const selected = answers.integrations;
  const { facts } = target;
  const ctx: Ctx = { ...target, selected, answers, packs: answers.archgate?.packs ?? [] };
  const actions: Action[] = [
    // `.npmrc` precedes every install (apply orders blocks before install), so
    // saved ranges use `~` from the first dependency on (HDEP-002).
    { kind: 'managedBlock', path: '.npmrc', body: 'save-prefix=~', comment: 'hash' },
    { kind: 'mergeJson', path: 'package.json', patch: { engines: { node: NODE_RANGE } } },
    { kind: 'writeFile', path: '.nvmrc', contents: '24\n', overwrite: false },
    { kind: 'writeFile', path: 'harness.config.json', contents: seedConfig(facts), overwrite: false },
    ...typescriptActions(facts),
    { kind: 'appendLines', path: '.gitignore', lines: ['node_modules/', '.env'] },
    { kind: 'writeFile', path: 'tsconfig.json', contents: TSCONFIG, overwrite: false },
  ];
  for (const integration of registry) {
    if (!selected.includes(integration.id)) continue;
    actions.push(...integration.plan(ctx, answers[integration.id] as SubChoice));
  }
  return actions;
}
