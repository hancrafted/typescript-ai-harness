import { cancel, confirm, intro, isCancel, log, multiselect, note, outro, spinner } from '@clack/prompts';

import { apply } from './apply';
import { realExec } from './exec';
import type { Facts } from './facts';
import { registry } from './integrations/registry';
import { ghTracker } from './labels';
import { mutationCommand } from './mutation/command';
import { buildPlan } from './plan';
import { orExit } from './prompt-util';
import { renderCommand } from './render/command';
import { detectOrStop } from './run';
import { summarize } from './summary';
import type { Action, Answers, IntegrationId } from './types';
import { readPushRefsFromStdin, verifyCommand } from './verify/command';

interface Target {
  cwd: string;
  facts: Facts;
  yes: boolean;
}

async function selectIntegrations(yes: boolean): Promise<IntegrationId[]> {
  if (yes) return registry.map((integration) => integration.id);
  return orExit(
    await multiselect({
      message: 'Which harness integrations? (all preselected — space toggles, enter confirms)',
      options: registry.map((integration) => ({ value: integration.id, label: integration.label })),
      initialValues: registry.map((integration) => integration.id),
      required: false,
    }),
  );
}

/**
 * `--yes`: skip every prompt and apply defaults (Testing Decisions' "untested
 * prompt shell" bypass, now exposed as a real flag). Integrations are all
 * selected; sub-option choices are left `undefined` so each Integration's own
 * `plan()` fallback (already required for tests) supplies the default.
 */
async function gatherAnswers(yes: boolean): Promise<Answers> {
  const integrations = await selectIntegrations(yes);
  const answers: Answers = { integrations };
  if (yes) return answers;
  for (const integration of registry) {
    if (!integrations.includes(integration.id) || !integration.promptSubOptions) continue;
    Object.assign(answers, { [integration.id]: await integration.promptSubOptions() });
  }
  return answers;
}

/** The plan's notices, then the follow-ups apply reported (for example the gh label commands). */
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
    // Both modes now direct-write and never install the Claude plugin (ADR-0005
    // v4 retired the `archgate init` shell-out that used to do it interactively),
    // so point the developer to it regardless of `--yes` (US-13).
    log.info('Run `archgate plugin install` to enable the archgate Claude plugin.');
  }
  outro('Done. Review the changes and commit when ready.');
}

function previewOnly(answers: Answers, target: Target): void {
  note(summarize(buildPlan(answers, target)).join('\n'), 'Planned changes (dry run)');
  outro('Dry run — nothing was changed.');
}

/** `typescript-ai-harness verify <plan>`: no prompts, the exit code is the verdict. */
async function verify(args: string[]): Promise<void> {
  process.exitCode = await verifyCommand(args, {
    cwd: process.cwd(),
    env: process.env,
    print: (text) => console.log(text),
    printError: (text) => console.error(text),
    readPushRefs: readPushRefsFromStdin,
  });
}

/** `typescript-ai-harness mutation [--gate]`: no prompts, the exit code is the verdict. */
async function mutation(args: string[]): Promise<void> {
  process.exitCode = await mutationCommand(args, {
    cwd: process.cwd(),
    env: process.env,
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  });
}

/** `typescript-ai-harness render <out-dir>`: the greenfield harness for the project in cwd, for the harness-update skill. */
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
