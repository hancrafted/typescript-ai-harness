/// <reference path="../rules.d.ts" />

// Sibling test for HADR-001-adr-content.rules.ts — pass and fail path per rule.

import { describe, expect, it } from 'vitest';
import ruleSet from './HADR-001-adr-content.rules';

interface Reported {
  message: string;
  file?: string;
}

function globToRegExp(pattern: string): RegExp {
  const escaped = pattern
    .split('**')
    .map((chunk) =>
      chunk
        .split('*')
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('[^/]*'),
    )
    .join('.*');
  return new RegExp(`^${escaped}$`);
}

function makeCtx(files: Record<string, string>, opts?: { config?: unknown }) {
  const violations: Reported[] = [];
  const warnings: Reported[] = [];
  const allPaths = [...Object.keys(files)];
  const ctx = {
    projectRoot: '/repo',
    scopedFiles: allPaths,
    changedFiles: [],
    async glob(pattern: string) {
      const re = globToRegExp(pattern);
      return allPaths.filter((f) => re.test(f));
    },
    async readFile(path: string) {
      if (path in files) return files[path];
      throw new Error(`ENOENT: ${path}`);
    },
    async readJSON(path: string) {
      if (path === '.archgate/config.json') return opts?.config ?? { domains: {} };
      throw new Error(`ENOENT: ${path}`);
    },
    report: {
      violation: (d: Reported) => violations.push(d),
      warning: (d: Reported) => warnings.push(d),
      info: () => {},
    },
  } as unknown as RuleContext;
  return { ctx, violations, warnings };
}

const ADR_PATH = '.archgate/adrs/GEN-001-adr.md';
const RULES_PATH = '.archgate/adrs/GEN-001-adr.rules.ts';

const FM = `---
type: adr
id: GEN-001
title: "ADR Contract"
domain: general
rules: true
files: [".archgate/adrs/**/*.{md,ts}"]
paths: [".archgate/adrs/**/*.md"]
description: "A well-formed fixture ADR."
---`;

const BODY = `
# ADR Contract

## Context

Why.

## Decision

Decided.

## Do's and Don'ts

Do this.

## Consequences

So.

## Compliance and Enforcement

Enforced.

## References

Links.
`;

const VALID_ADR = `${FM}\n${BODY}`;

function passingFiles(): Record<string, string> {
  return {
    [ADR_PATH]: VALID_ADR,
    [RULES_PATH]: 'export default { rules: {} };',
  };
}

const rules = ruleSet.rules;

describe('adr-size-budget', () => {
  it('passes an ADR under the budget', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx(passingFiles());
    // ACT
    await rules['adr-size-budget'].check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('fails an ADR over the budget', async () => {
    // ARRANGE
    const files = passingFiles();
    files[ADR_PATH] = VALID_ADR + 'x'.repeat(12_000);
    const { ctx, violations } = makeCtx(files);
    // ACT
    await rules['adr-size-budget'].check(ctx);
    // ASSERT
    expect(violations.some((v) => /over the 12000-character budget/.test(v.message))).toBe(true);
  });

  it('counts astral rule markers as one character each', async () => {
    // ARRANGE
    // 11_999 code points + one 📜 (two UTF-16 units) is 12_000 by wc -m and
    // 12_001 by String.length — the budget must agree with wc -m.
    const files = passingFiles();
    files[ADR_PATH] = 'a'.repeat(11_999) + '\u{1F4DC}';
    const { ctx, violations } = makeCtx(files);
    // ACT
    await rules['adr-size-budget'].check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });
});
