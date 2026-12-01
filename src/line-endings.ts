import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Rewrite CRLF to LF in every text file below `dir`; binary files (with a NUL byte) stay as they are. */
export function normalizeLineEndings(dir: string): void {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) normalizeLineEndings(path);
    else if (entry.isFile()) {
      const bytes = readFileSync(path);
      if (bytes.includes(0) || !bytes.includes('\r\n')) continue;
      writeFileSync(path, bytes.toString('utf8').replaceAll('\r\n', '\n'), { mode: statSync(path).mode });
    }
  }
}
