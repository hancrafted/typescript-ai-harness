/// <reference path="../rules.d.ts" />

// Sibling test for HADR-004-adr-rules-files.rules.ts — pass and fail path per rule.

import { describe, expect, it } from 'vitest';
import ruleSet from './HADR-004-adr-rules-files.rules';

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

// ---- Shape-grammar (§5) and companion rules-file (§6) rules ----

const TEST_PATH = '.archgate/adrs/GEN-001-adr.rules.test.ts';

// A companion rules file whose single rule key is what the marker tests reference.
const DEMO_RULES = "export default { rules: { 'demo-rule': { async check() {} } } };";

// Build an ADR from a custom Decision and Do's/Don'ts body; the other sections are trivial.
function adrWith(decision: string, dosDonts: string): string {
  return `${FM}

# T

## Context

Why.

## Decision

${decision}

## Do's and Don'ts

${dosDonts}

## Consequences

So.

## Compliance and Enforcement

Enforced.

## References

Links.
`;
}

describe('adr-rules-test-sibling', () => {
  it('passes when a rules file has its sibling test', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ [RULES_PATH]: DEMO_RULES, [TEST_PATH]: '' });
    // ACT
    await rules['adr-rules-test-sibling'].check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('fails when the sibling test is absent', async () => {
    // ARRANGE
    const { ctx, violations } = makeCtx({ [RULES_PATH]: DEMO_RULES });
    // ACT
    await rules['adr-rules-test-sibling'].check(ctx);
    // ASSERT
    expect(violations.some((v) => /no sibling test/.test(v.message))).toBe(true);
  });
});

describe('adr-message-provenance', () => {
  it('passes when every rule embeds its provenance tag', async () => {
    // ARRANGE
    const src =
      "export default { rules: { 'demo-rule': { async check(ctx) { ctx.report.violation({ message: '(GEN-001 [demo-rule])' }); } } } };";
    const { ctx, violations } = makeCtx({ [RULES_PATH]: src });
    // ACT
    await rules['adr-message-provenance'].check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('fails when a rule omits its provenance tag', async () => {
    // ARRANGE
    const src =
      "export default { rules: { 'demo-rule': { async check(ctx) { ctx.report.violation({ message: 'no tag here' }); } } } };";
    const { ctx, violations } = makeCtx({ [RULES_PATH]: src });
    // ACT
    await rules['adr-message-provenance'].check(ctx);
    // ASSERT
    expect(violations.some((v) => /must embed the provenance literal/.test(v.message))).toBe(true);
  });
});

describe('adr-error-tier', () => {
  it('passes rules declaring error severity or none', async () => {
    // ARRANGE
    const src =
      "export default { rules: { 'demo-rule': { severity: 'error', async check() {} }, 'other-rule': { async check() {} } } };";
    const { ctx, violations } = makeCtx({ [RULES_PATH]: src });
    // ACT
    await rules['adr-error-tier'].check(ctx);
    // ASSERT
    expect(violations).toEqual([]);
  });

  it('fails a warning-tier rule', async () => {
    // ARRANGE
    const src = "export default { rules: { 'demo-rule': { severity: 'warning', async check() {} } } };";
    const { ctx, violations } = makeCtx({ [RULES_PATH]: src });
    // ACT
    await rules['adr-error-tier'].check(ctx);
    // ASSERT
    expect(violations.some((v) => /runs every rule at 'error'/.test(v.message))).toBe(true);
  });
});
