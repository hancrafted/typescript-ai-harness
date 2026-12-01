import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { HARNESS_VERSION } from './harness-config';

describe('HARNESS_VERSION', () => {
  it('tracks package.json, never a hand-copied literal', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(HARNESS_VERSION).toBe(pkg.version);
  });
});

describe('publish surface', () => {
  it('ships only the built bundle and the captured asset', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      files: string[];
    };
    expect(pkg.files).toEqual(['dist', 'assets']);
  });
});
