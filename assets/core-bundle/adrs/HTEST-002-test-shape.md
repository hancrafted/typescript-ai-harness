---
type: adr
id: HTEST-002
title: 'Test Shape'
domain: harness-test
rules: true
files: ['**/*.test.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', 'harness.config.json']
paths: ['**/*.test.{ts,tsx,mts,cts,js,jsx,mjs,cjs}']
description: 'Every test file splits into success cases, failure cases and edge cases, and every test body carries ARRANGE, ACT and ASSERT markers.'
---

# Test Shape

## Context

A suite that has only happy paths looks complete and is not. Three fixed blocks make a missing failure or edge case visible as an empty block. A fixed body shape lets a reader find the input, the action and the claim in any test at once.

## Decision

### 1. Three blocks (📜 Rule: `suite-three-blocks`)

1. A test file MUST split at top level into exactly three `describe` blocks, `success cases`, `failure cases` and `edge cases`, once each, each with at least one test. There is no fourth name.
2. A lane file (`*.slow.test.ts`, `*.build.test.ts`) and its fast sibling hold the three blocks between them.
3. `describe` MUST NOT nest past two levels, and a test MUST NOT sit at file top level.

### 2. Marked bodies (📜 Rule: `test-body-aaa`)

1. Every test body MUST carry `// ARRANGE`, `// ACT` and `// ASSERT`, in upper case, exactly once each, in that order, one marker per comment.
2. The `// ASSERT` block holds no magic value; name it in `// ARRANGE`.

## Do's and Don'ts

### Do's

1. **DO** split every suite into `success cases`, `failure cases` and `edge cases`. (Decision 1, 📜 Rule: `suite-three-blocks`)
2. **DO** treat a block you cannot fill as a question about the subject. (Decision 1)
3. **DO** mark every body `// ARRANGE`, `// ACT`, `// ASSERT`. (Decision 2, 📜 Rule: `test-body-aaa`)
4. **DO** keep the rich matcher in `// ASSERT`: `expect(seen).toContain(key)`. (Decision 2)

### Don'ts

1. **DON'T** add a fourth top-level block or a test outside the three. (Decision 1)
2. **DON'T** merge markers: `// ARRANGE / ACT` is two markers short. (Decision 2)
3. **DON'T** collapse an assertion into a boolean in `// ACT`. (Decision 2)

## Consequences

**Positive:**

1. **Missing cases surface:** an empty failure block is visible in review.
2. **Uniform tests:** an agent reads any test the same way.

**Negative:**

1. **Ceremony:** a one-line test still carries three markers.

**Risks:**

1. **Filler tests fill a block.** **Mitigation:** review reads each block for a real case.

## Compliance and Enforcement

1. **Rules** (archgate, error): `suite-three-blocks` and `test-body-aaa` on every governed `*.test.*` file (`sourceGlobs` less this ADR's `adrExemptions`).
2. **Review:** nesting depth, magic values in `// ASSERT`, rich matchers.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HTEST-001 Test Determinism](./HTEST-001-test-determinism.md)
- [HCODE-003 Comments](./HCODE-003-comments.md) — registers the three markers.
