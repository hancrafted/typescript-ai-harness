---
type: adr
id: HMOD-002
title: 'File Classifiers and Names'
domain: harness-module
rules: true
files: ['src/packages/**', 'harness.config.json']
paths: ['src/packages/**']
description: 'Position decides the public surface and one suffix decides the discipline: root files have no classifier, every deeper file has exactly one of .pure, .impure, .types or .test, and every name is a kebab-case subject.'
---

# File Classifiers and Names

## Context

A reader learns what a file may do from its name before opening it. One classifier per file makes the discipline inside addressable by a glob, so each classifier gets its own ADR and its own graph rules. Names such as `utils` or `helpers` say nothing about what a file holds, and they collect unrelated code.

## Decision

### 1. One classifier (📜 Rule: `hmod-file-names`)

1. A Package root file MUST be a kebab-case entry point with no classifier.
2. Every file below a Package root MUST carry exactly one classifier: `.pure` (HMOD-004), `.impure` (HMOD-005), `.types` (HMOD-003) or `.test`. The test lanes `.slow.test` and `.build.test` (HTEST-003) count as `.test`.
3. A doubled classifier, an unclassified subfolder file and a classified root file MUST fail.

### 2. Names

1. Every file and folder name MUST be kebab-case.
2. A name MUST state its subject; `utils`, `common`, `helpers` and `misc` are banned.
3. `.adapter` and `.orchestrator` are not classifiers.

## Do's and Don'ts

### Do's

1. **DO** give every subfolder file exactly one classifier. (Decision 1, 📜 Rule: `hmod-file-names`)
2. **DO** name a file after the subject it serves: `price-rounding.pure.ts`. (Decision 2)
3. **DO** rename the suffix when a file's discipline changes. (Decision 1)

### Don'ts

1. **DON'T** stack classifiers: `x.pure.types.ts`. (Decision 1)
2. **DON'T** classify a Package root file. (Decision 1)
3. **DON'T** name a file or folder `utils`, `common`, `helpers` or `misc`. (Decision 2)

## Consequences

**Positive:**

1. **Readable names:** the discipline of a file is in its name.
2. **Glob governance:** each classifier is one glob for ADRs and graph rules.

**Negative:**

1. **Rename friction:** a change of discipline renames the file and its imports.

**Risks:**

1. **Four classifiers do not fit some file.** **Mitigation:** the misfit surfaces as a review question and can amend this ADR.

## Compliance and Enforcement

1. **Rule** `hmod-file-names` (archgate, error): governed files under `src/packages/`.
2. **Review:** a name states its subject.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HMOD-001 Source Layout](./HMOD-001-source-layout.md)
- [HTEST-003 Test Lanes](./HTEST-003-test-lanes.md)
- [Go blog: package names](https://go.dev/blog/package-names)
