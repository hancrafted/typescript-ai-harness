import { registry } from './integrations/registry';
import type { Answers, IntegrationId } from './types';

export function fullPreset(): Answers {
  const answers: Answers = { integrations: registry.map((integration) => integration.id) };
  for (const integration of registry) {
    const choice = integration.recommended?.();
    if (choice !== undefined) Object.assign(answers, { [integration.id]: choice });
  }
  return answers;
}

export function deselect(answers: Answers, ids: readonly IntegrationId[]): Answers {
  const kept: Answers = { ...answers, integrations: answers.integrations.filter((id) => !ids.includes(id)) };
  for (const id of ids) delete kept[id];
  return kept;
}
