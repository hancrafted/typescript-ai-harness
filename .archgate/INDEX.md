---
type: index
title: "ADR Index"
description: "Progressive disclosure index for ADRs in .archgate/adrs, with each ADR's steer glob and what it owns."
tags: index-adr
---

# Architecture Decision Records

The harness ADRs, listed by the bundle manifest `harness-bundle.json`. `HMOD-*` is the optional module-structure pack.

- **[HADR-001: ADR Content](./adrs/HADR-001-adr-content.md)**:
    - `Trigger`: `['.archgate/adrs/**']`
    - What an ADR holds: one decision, no project-specific prose, project values in harness.config.json, and a size budget.
- **[HADR-002: ADR Layout and Frontmatter](./adrs/HADR-002-adr-layout-and-frontmatter.md)**:
    - `Trigger`: `['.archgate/adrs/**']`
    - Where ADR files sit and what their frontmatter declares: a flat .archgate/adrs/, the required keys led by type: adr, a registered domain, and inline glob lists.
- **[HADR-003: ADR Body Shape](./adrs/HADR-003-adr-body-shape.md)**:
    - `Trigger`: `['.archgate/adrs/**']`
    - The body every ADR carries: six canonical sections, numbered Decision anchors, numbered Do's and Don'ts blocks, and rule markers on both sides.
- **[HADR-004: ADR Rules Files](./adrs/HADR-004-adr-rules-files.md)**:
    - `Trigger`: `['.archgate/adrs/*.rules*.ts']`
    - What a companion rules file owes: a sibling test, a provenance tag in every message, the error tier, and no imports.
- **[HADR-005: ADR Symlink for Claude Code Rules](./adrs/HADR-005-adr-symlink-claude-rules.md)**:
    - `Trigger`: `['.archgate/adrs/*.md']`
    - Each ADR with a non-empty paths: has a real .claude/rules symlink, so Claude Code loads it on a matching read; no link without a scope, and no orphan.
- **[HCODE-001: Lint and Format Toolchain](./adrs/HCODE-001-lint-and-format-toolchain.md)**:
    - `Trigger`: `['package.json', '.oxlintrc.json', '.oxfmtrc.json', '.fallowrc.json', '.lintstagedrc.json']`
    - Which tools lint, format, type-check and guard the dependency graph: oxlint (type-aware), oxfmt, TypeScript 7, and fallow for boundaries and mutation; no ESLint or Prettier.
- **[HCODE-002: No Suppression Directives](./adrs/HCODE-002-no-suppression-directives.md)**:
    - `Trigger`: `['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}']`
    - No inline eslint-*, oxlint-* or fallow-* suppression directive in governed code: an exception lives in reviewed tool config, behind a glob, with its reason.
- **[HCODE-003: Comments](./adrs/HCODE-003-comments.md)**:
    - `Trigger`: `['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,css}']`
    - Governed code carries no prose comment: a reason moves down a ladder into a name, a type, a test, a pointer marker or the commit body. Only registered markers survive, and JSDoc on exports is allowed only in the files harness.config.json lists.
- **[HCODE-004: Pointer Markers](./adrs/HCODE-004-pointer-markers.md)**:
    - `Trigger`: `['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,css}']`
    - A pointer marker (decision:, spec:, evidence:) names one in-repo target, sits directly above its code, and its target is checked offline; an external URL fails.
- **[HCODE-005: Naming](./adrs/HCODE-005-naming.md)**:
    - `Trigger`: `['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}']`
    - A name is a glossary term, the value's role and its unit; units are suffixes spelled in full, and abbreviated unit suffixes fail.
- **[HDEP-001: Dependency Admission Bar](./adrs/HDEP-001-dependency-admission-bar.md)**:
    - `Trigger`: `['package.json']`
    - The four signals a new dependency is screened against before a human approves it, and where a missed signal is recorded.
- **[HDEP-002: Version Ranges](./adrs/HDEP-002-version-ranges.md)**:
    - `Trigger`: `['package.json', '.npmrc']`
    - Every dependency is a ~ range or an exact pin, and .npmrc sets save-prefix=~ before the first install.
- **[HDEP-003: Dependency Graph Base](./adrs/HDEP-003-dependency-graph-base.md)**:
    - `Trigger`: `['.fallowrc.json']`
    - The base rules every dependency graph obeys: no cycles, no orphan modules, no production import of a devDependency, no unresolvable import, no source import of a test, and every file in a zone with a rule.
- **[HMOD-001: Source Layout](./adrs/HMOD-001-source-layout.md)**:
    - `Trigger`: `['src/**']`
    - Every source file under src/ sits in a flat Package under src/packages/; root files are entry points, subfolders are private, and no barrel re-exports a subtree.
- **[HMOD-002: File Classifiers and Names](./adrs/HMOD-002-file-classifiers-and-names.md)**:
    - `Trigger`: `['src/packages/**']`
    - Position decides the public surface and one suffix decides the discipline: root files have no classifier, every deeper file has exactly one of .pure, .impure, .types or .test, and every name is a kebab-case subject.
- **[HMOD-003: The types Classifier](./adrs/HMOD-003-types-classifier.md)**:
    - `Trigger`: `['src/packages/**/*.types.*']`
    - Every exported type declaration lives in a .types file, and a .types file holds declarations only: no runtime value, no runtime import, no executable statement.
- **[HMOD-004: The pure Classifier](./adrs/HMOD-004-pure-classifier.md)**:
    - `Trigger`: `['src/**/*.pure.*']`
    - A .pure file holds members whose result is a function of their arguments alone: no ambient read, no Node builtin, no import of an .impure file, no mutation of arguments or module state.
- **[HMOD-005: The impure Classifier](./adrs/HMOD-005-impure-classifier.md)**:
    - `Trigger`: `['src/**/*.impure.*']`
    - The impure classifier is the last resort for files with dependencies or effects: effects sit at the edges of a call, and deterministic logic moves to a .pure file that takes its data as arguments.
- **[HMOD-006: Package Boundaries](./adrs/HMOD-006-package-boundaries.md)**:
    - `Trigger`: `['src/packages/**']`
    - Packages import each other only through entry points, never through private internals or tests/, the allowed directions come from harness.config.json zones, and only a declared gate Package reaches Node builtins.
- **[HTEST-001: Test Determinism](./adrs/HTEST-001-test-determinism.md)**:
    - `Trigger`: `['**/*.{test,spec}.{ts,tsx,mts,cts,js,jsx,mjs,cjs}']`
    - A test is deterministic and proves real behaviour: no mocks, spies, snapshots, skipped or focused tests, ambient clocks or ambient randomness.
- **[HTEST-002: Test Shape](./adrs/HTEST-002-test-shape.md)**:
    - `Trigger`: `['**/*.test.{ts,tsx,mts,cts,js,jsx,mjs,cjs}']`
    - Every test file splits into success cases, failure cases and edge cases, and every test body carries ARRANGE, ACT and ASSERT markers.
- **[HTEST-003: Test Lanes](./adrs/HTEST-003-test-lanes.md)**:
    - `Trigger`: `['**/*.test.{ts,tsx,mts,cts,js,jsx,mjs,cjs}', 'vitest*.config.*']`
    - Tests run in lanes chosen by file suffix: a fast lane with a checked 3 s budget per test, a .slow lane for changed code and nightly, and a .build lane after a build.
