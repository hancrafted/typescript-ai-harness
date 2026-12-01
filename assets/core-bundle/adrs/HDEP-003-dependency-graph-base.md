---
type: adr
id: HDEP-003
title: 'Dependency Graph Base'
domain: harness-dep
rules: false
files: ['.fallowrc.json', 'harness.config.json']
paths: ['.fallowrc.json']
description: 'The base rules every dependency graph obeys: no cycles, no orphan modules, no production import of a devDependency, no unresolvable import, no source import of a test, and every file in a zone with a rule.'
---

# Dependency Graph Base

## Context

A dependency graph degrades one import at a time, and each import looks harmless in review. A cycle makes modules impossible to test alone. An orphan is dead code that agents still read and copy. A production import of a devDependency breaks the published build. A source file that imports a test couples the product to its checks. These rules hold in every project, so they are a base set; a project's own zones and their allowlists come from `harness.config.json`.

## Decision

### 1. Base rules

1. The graph MUST have no import cycle.
2. Every module MUST be reachable from an entry point.
3. Production code MUST NOT import a devDependency.
4. Every import MUST resolve, and every imported package MUST be declared in `package.json`.
5. Production code MUST NOT import a test file.

### 2. Zones

1. Every source file MUST be in a zone, and every zone MUST have a rule; an empty allowlist means a zone imports only from itself.
2. Zone globs and their allowlists MUST come from `zoneGlobs` in `harness.config.json`.
3. An exception MUST live in the graph tool's config behind a glob, never inline (HCODE-002).

## Do's and Don'ts

### Do's

1. **DO** break a cycle by moving the shared part into a lower zone. (Decision 1)
2. **DO** delete an orphan module, or wire it to an entry point. (Decision 1)
3. **DO** add a new folder to a zone in `harness.config.json` in the change that creates it. (Decision 2)

### Don'ts

1. **DON'T** import a devDependency from production code. (Decision 1)
2. **DON'T** import a test helper from source. (Decision 1)
3. **DON'T** widen a zone's allowlist to pass one import; review the boundary first. (Decision 2)

## Consequences

**Positive:**

1. **A clean graph:** cycles, dead modules and wrong-layer imports fail before merge.
2. **No escape:** a new folder outside every zone fails the check.

**Negative:**

1. **Upkeep:** zones need an edit when the layout changes.

**Risks:**

1. **The tool reports success on an empty graph.** **Mitigation:** the check fails on a file outside every zone (`coverage.requireAllFiles`), so an unread file cannot pass silently.

## Compliance and Enforcement

1. **Graph tool** (HCODE-001): fallow with `circular-dependencies`, `unused-files`, `unresolved-imports`, `unlisted-dependencies`, `dev-dependencies-in-production` and `boundary-violation` at `error`, a `tests` zone that no zone may import, and `coverage.requireAllFiles: true`. `verify` runs it.
2. **Review:** allowlist changes in `harness.config.json`.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HCODE-001 Lint and Format Toolchain](./HCODE-001-lint-and-format-toolchain.md)
- [HMOD-006 Package Boundaries](./HMOD-006-package-boundaries.md)
- [fallow boundaries](https://fallow.tools/docs/)
