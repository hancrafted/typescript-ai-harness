---
type: adr
id: HMOD-001
title: 'Source Layout'
domain: harness-module
rules: true
files: ['src/**', 'harness.config.json']
paths: ['src/**']
description: 'Every source file under src/ sits in a flat Package under src/packages/; root files are entry points, subfolders are private, and no barrel re-exports a subtree.'
---

# Source Layout

## Context

An agent navigates a codebase by its folders. When every source file sits in a Package with a small public surface, the agent finds entry points by listing one folder, and private code stays private. Uniform positions also make every file addressable by a glob, so ADRs and the graph tool reach it.

Example shape:

```text
src/packages/
  <package-name>/
    index.ts                 entry point
    lib/
      <subject>.pure.ts
      <subject>.test.ts
      <subject>.impure.ts
      <subject>.types.ts
    tests/
      <scenario>.test.ts
```

## Decision

### 1. Packages (📜 Rule: `hmod-source-layout`)

1. Every source file under `src/` MUST sit in a Package: a kebab-case folder directly under `src/packages/`.
2. `src/packages/` MUST hold only Package folders and agent instructions (`AGENTS.md`, `CLAUDE.md`).
3. Packages MUST NOT nest.

### 2. Public surface

1. A Package's root files are its entry points; every file in a subfolder is private.
2. A Package MAY expose several narrow entry points; a barrel that re-exports a whole subtree MUST NOT exist.
3. A Package's `tests/` folder is private and reaches the Package only through its entry points.

## Do's and Don'ts

### Do's

1. **DO** put each source file in a Package under `src/packages/`. (Decision 1, 📜 Rule: `hmod-source-layout`)
2. **DO** expose several small entry points rather than one barrel. (Decision 2)
3. **DO** compose two Packages in a third Package that imports both entry points. (Decision 1)

### Don'ts

1. **DON'T** put a source file directly in `src/` or `src/packages/`. (Decision 1)
2. **DON'T** nest a Package inside a Package. (Decision 1)
3. **DON'T** add a barrel that re-exports a whole subtree. (Decision 2)

## Consequences

**Positive:**

1. **Deep modules:** a small public surface over private internals.
2. **Glob-addressable files:** ADRs and the graph tool reach every file.

**Negative:**

1. **Flat Packages:** a subsystem needs a third Package to compose two others.

**Risks:**

1. **A barrel returns under a legal name.** **Mitigation:** review reads every new root file.

## Compliance and Enforcement

1. **Rule** `hmod-source-layout` (archgate, error): governed files under `src/`.
2. **Graph tool:** the Package zones of HMOD-006 hold the import side.
3. **Review:** barrels (§2.2).

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HMOD-002 File Classifiers and Names](./HMOD-002-file-classifiers-and-names.md)
- [HMOD-006 Package Boundaries](./HMOD-006-package-boundaries.md)
