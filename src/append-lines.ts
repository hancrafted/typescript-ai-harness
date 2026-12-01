import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function appendMissingLines(cwd: string, relativePath: string, lines: string[]): void {
  const path = join(cwd, relativePath);
  const existing = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const present = new Set(existing.split('\n').map((line) => line.trim()));
  const missing = [...new Set(lines)].filter((line) => !present.has(line.trim()));
  if (!missing.length) return;
  const prefix = existing && !existing.endsWith('\n') ? '\n' : '';
  appendFileSync(path, `${prefix}${missing.join('\n')}\n`);
}
