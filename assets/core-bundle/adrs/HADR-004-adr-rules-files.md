---
type: adr
id: HADR-004
title: 'ADR Rules Files'
domain: harness-adr
rules: true
files: ['.archgate/adrs/*.rules.ts', '.archgate/adrs/*.rules.test.ts']
paths: ['.archgate/adrs/*.rules*.ts']
description: 'What a companion rules file owes: a sibling test, a provenance tag in every message, the error tier, and no imports.'
---

# ADR Rules Files

## Context

A rule without a test can pass on every input and still look green. A finding that does not name its ADR sends the reader to search for it. A warning tier lets a finding through every gate. archgate blocks imports in rules files other than a few `node:` modules, so each rules file is self-contained.

## Decision

### 1. Sibling test (📜 Rule: `adr-rules-test-sibling`)

1. Every `<ID>-<slug>.rules.ts` MUST have a sibling `<ID>-<slug>.rules.test.ts` that runs each rule on a passing and a failing input.
2. A rules test MUST build its `RuleContext` stand-in by hand in the test file.

### 2. Provenance (📜 Rule: `adr-message-provenance`)

1. Every report message MUST embed `(<ID> [<rule-key>])`.

### 3. Error tier (📜 Rule: `adr-error-tier`)

1. Every rule MUST run at the `error` tier. A finding that must not block is not a rule.

### 4. Self-contained

1. A rules file MUST NOT import another file of the project; it reads the project only through the `RuleContext` API.
2. A rule that needs a project value MUST read it from `harness.config.json` through `ctx.readJSON`.

## Do's and Don'ts

### Do's

1. **DO** add a `.rules.test.ts` with a pass and a fail case for each rule. (Decision 1, 📜 Rule: `adr-rules-test-sibling`)
2. **DO** end every message with `(<ID> [<rule-key>])`. (Decision 2, 📜 Rule: `adr-message-provenance`)
3. **DO** leave `severity` at `error`, or omit it. (Decision 3, 📜 Rule: `adr-error-tier`)
4. **DO** copy a small helper into each rules file that needs it. (Decision 4)

### Don'ts

1. **DON'T** ship a rules file without its test. (Decision 1)
2. **DON'T** declare a `warning` or `info` severity. (Decision 3)
3. **DON'T** import a shared helper module into a rules file; archgate blocks it. (Decision 4)

## Consequences

**Positive:**

1. **Tested governance:** every rule is proven on a pass and a fail.
2. **Traceable findings:** each message names its ADR and rule.
3. **Binary gate:** a finding blocks, or the rule does not exist.

**Negative:**

1. **Duplicated helpers:** frontmatter and glob helpers repeat across rules files.

**Risks:**

1. **Duplicated helpers drift.** **Mitigation:** each copy has its own tests through the rule that uses it.

## Compliance and Enforcement

1. **Rules** (archgate, error): `adr-rules-test-sibling`, `adr-message-provenance`, `adr-error-tier`.
2. **archgate security scan:** rejects an import in a rules file (§4).

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HADR-003 ADR Body Shape](./HADR-003-adr-body-shape.md)
- [HTEST-001 Test Determinism](./HTEST-001-test-determinism.md)
- [archgate rules authoring](https://cli.archgate.dev/) — the `RuleContext` API.
