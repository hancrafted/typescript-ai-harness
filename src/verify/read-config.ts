import { readFileSync } from 'node:fs';
import path from 'node:path';

import { parseVerifyConfig } from './config';
import { detectBaseBranch } from './git-facts';
import type { VerifyConfig } from './types';

/** `harness.config.json` of the Target as verify settings; a missing or unreadable file means the defaults. */
export function readConfig(cwd: string): VerifyConfig {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path.join(cwd, 'harness.config.json'), 'utf8'));
  } catch {
    raw = {};
  }
  return parseVerifyConfig(raw, detectBaseBranch(cwd));
}
