import { cancel, confirm, intro, isCancel, log, multiselect, note, outro, select, spinner } from '@clack/prompts';

import { apply } from './apply';
import { realExec } from './exec';
import type { Facts } from './facts';
import { registry } from './integrations/registry';
import { ghTracker } from './labels';
import { mutationCommand } from './mutation/command';
import { buildPlan } from './plan';
import { deselect, fullPreset } from './preset';
import { orExit } from './prompt-util';
import { renderCommand } from './render/command';
import { detectOrStop } from './run';
import { summarize } from './summary';
import type { Action, Answers } from './types';
import { readPushRefsFromStdin, verifyCommand } from './verify/command';

interface Target {
  cwd: string;
  facts: Facts;
  yes: boolean;
}

const FULL = 'full';
const CUSTOM = 'custom';

async function wantsFullPreset(): Promise<boolean> {
  const mode = orExit(
    await select({
      message: 'Which harness?',
      options: [
        {
          value: FULL,
          label: 'Full harness (recommended)',
          hint: 'every integration, recommended options, no questions',
        },
        { value: CUSTOM, label: 'Choose integrations and options' },
      ],
      initialValue: FULL,
    }),
  );
  return mode === FULL;
}

async function chooseIntegrations(preset: Answers): Promise<Answers> {
  const chosen = orExit(
    await multiselect({
      message: 'Which harness integrations? (all preselected, space toggles, enter confirms)',
      options: registry.map((integration) => ({ value: integration.id, label: integration.label })),
      initialValues: preset.integrations,
      required: false,
    }),
  );
  const answers = deselect(
    preset,
    preset.integrations.filter((id) => !chosen.includes(id)),
  );
  for (const integration of registry) {
    if (!chosen.includes(integration.id) || !integration.promptSubOptions) continue;
    Object.assign(answers, { [integration.id]: await integration.promptSubOptions() });
  }
  return answers;
}

async function gatherAnswers(yes: boolean): Promise<Answers> {
  const preset = fullPreset();
  if (yes || (await wantsFullPreset())) return preset;
  return chooseIntegrations(preset);
}

function warnNotices(actions: Action[], followUps: string[]): void {
  for (const action of actions) if (action.kind === 'notice') log.warn(action.message);
  for (const followUp of followUps) log.warn(followUp);
}

async function confirmAndApply(answers: Answers, target: Target): Promise<void> {
  const { cwd, yes } = target;
  const actions = buildPlan(answers, target);
  note(summarize(actions).join('\n'), 'Planned changes');
  if (!yes) {
    const ok = await confirm({ message: 'Apply this harness to the current project?' });
    if (isCancel(ok) || !ok) {
      cancel('Aborted — nothing was changed.');
      return;
    }
  }
  const progress = spinner();
  progress.start('Applying harness');
  const report = await apply(actions, {
    cwd,
    exec: realExec,
    tracker: ghTracker,
    log: (message) => progress.message(message),
  });
  progress.stop('Harness applied.');
  warnNotices(actions, report.notices);
  if (answers.integrations.includes('archgate')) {
    log.info('Run `archgate plugin install` to enable the archgate Claude plugin.');
  }
  outro('Done. Review the changes and commit when ready.');
}

function previewOnly(answers: Answers, target: Target): void {
  note(summarize(buildPlan(answers, target)).join('\n'), 'Planned changes (dry run)');
  outro('Dry run — nothing was changed.');
}

async function verify(args: string[]): Promise<void> {
  process.exitCode = await verifyCommand(args, {
    cwd: process.cwd(),
    env: process.env,
    print: (text) => console.log(text),
    printError: (text) => console.error(text),
    readPushRefs: readPushRefsFromStdin,
  });
}

async function mutation(args: string[]): Promise<void> {
  process.exitCode = await mutationCommand(args, {
    cwd: process.cwd(),
    env: process.env,
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  });
}

async function render(args: string[]): Promise<void> {
  process.exitCode = await renderCommand(args, {
    cwd: process.cwd(),
    print: (text) => console.log(text),
    printError: (text) => console.error(text),
  });
}

export async function main(): Promise<void> {
  if (process.argv[2] === 'render') return render(process.argv.slice(3));
  if (process.argv[2] === 'verify') return verify(process.argv.slice(3));
  if (process.argv[2] === 'mutation') return mutation(process.argv.slice(3));
  const dryRun = process.argv.includes('--dry-run');
  const yes = process.argv.includes('--yes');
  const cwd = process.cwd();
  intro('typescript-ai-harness');
  const facts = await detectOrStop(cwd);
  const answers = await gatherAnswers(yes);
  const target: Target = { cwd, facts, yes };
  if (dryRun) previewOnly(answers, target);
  else await confirmAndApply(answers, target);
}

main().catch((error: unknown) => {
  log.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
