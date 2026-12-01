---
type: adr
id: HTEST-003
title: 'Test Lanes'
domain: harness-test
rules: false
files: ['**/*.test.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', 'vitest.config.ts']
paths: ['**/*.test.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', 'vitest*.config.*']
description: 'Tests run in lanes chosen by file suffix: a fast lane with a checked 3 s budget per test, a .slow lane for changed code and nightly, and a .build lane after a build.'
---

# Test Lanes

## Context

Agents run tests at every step, often several agents on one machine. A suite with slow tests in it times out under load and pushes agents to skip it. Lanes keep the inner loop fast and still run every test before code reaches the default branch.

## Decision

### 1. Lanes by suffix

1. `*.test.ts` is the fast lane: it runs in every plan of `verify`, and each test MUST finish within 3 s on CI.
2. `*.slow.test.ts` holds a test that does seconds of real work or reads the live repository; it runs at push for code changed since the merge-base with the default branch, and in full nightly.
3. `*.build.test.ts` checks built output; it runs after `build`.

### 2. The budget

1. The fast-lane budget MUST be checked: a fast test over 3 s fails the lane and names the test.
2. A test over budget MUST move to `*.slow.test.ts` or get faster.

## Do's and Don'ts

### Do's

1. **DO** put a slow test in `<name>.slow.test.ts` beside its fast sibling. (Decision 1)
2. **DO** put a test that needs a build in `<name>.build.test.ts`. (Decision 1)
3. **DO** move or speed up a test the budget names. (Decision 2)

### Don'ts

1. **DON'T** raise a test timeout to fit a slow test into the fast lane. (Decision 2)
2. **DON'T** invent a lane suffix beside `.slow` and `.build`. (Decision 1)

## Consequences

**Positive:**

1. **Fast loop:** the fast lane stays within seconds.
2. **Full coverage:** every test still runs before release.

**Negative:**

1. **Late failures:** a slow test fails at push or nightly, not at commit.

**Risks:**

1. **A slow test misses the change it guards.** **Mitigation:** the nightly run executes the full slow lane.

## Compliance and Enforcement

1. **`verify` subcommand:** selects the lanes per plan and checks the budget.
2. **Nightly CI:** full slow lane and budget report.
3. **Review:** suffix choice.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HTEST-001 Test Determinism](./HTEST-001-test-determinism.md)
- [HTEST-002 Test Shape](./HTEST-002-test-shape.md)
- [Vitest configuration](https://vitest.dev/config/)
