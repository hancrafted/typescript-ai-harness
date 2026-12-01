import type { Facts } from './facts';
import { registry } from './integrations/registry';
import type { Action, Answers, Ctx } from './types';
import { decideTypescript } from './typescript-policy';

export const NODE_RANGE = '>=24 <25 || >=26';

function seedConfig(facts: Facts): string {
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

function typescriptActions(facts: Facts): Action[] {
  const { install, notice } = decideTypescript(facts);
  const actions: Action[] = [];
  if (install) actions.push({ kind: 'installDeps', dev: [install] });
  if (notice) actions.push({ kind: 'notice', message: notice });
  return actions;
}

export function buildPlan(answers: Answers, target: Pick<Ctx, 'cwd' | 'facts' | 'yes'>): Action[] {
  const selected = answers.integrations;
  const { facts } = target;
  const ctx: Ctx = { ...target, selected, answers, packs: answers.archgate?.packs ?? [] };
  const actions: Action[] = [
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
    actions.push(...integration.plan(ctx, answers[integration.id]));
  }
  return actions;
}
