---
type: adr
id: HCODE-001
title: 'Lint and Format Toolchain'
domain: harness-code
rules: false
files: ['package.json', '.oxlintrc.json', '.oxfmtrc.json', '.fallowrc.json']
paths: ['package.json', '.oxlintrc.json', '.oxfmtrc.json', '.fallowrc.json', '.lintstagedrc.json']
description: 'Which tools lint, format, type-check and guard the dependency graph: oxlint (type-aware), oxfmt, TypeScript 7, and fallow for boundaries and mutation; no ESLint or Prettier.'
---

# Lint and Format Toolchain

## Context

Several agents run checks on one machine at the same time, so check time is paid in parallel. ESLint with typescript-eslint and Prettier are slow on a cold run, and typescript-eslint has no TypeScript 7 support (its peer range ends below 6.1). The oxc tools are native, fast on a cold run, and need no cache.

The architecture tool was chosen by a spike that ran both candidates on a large app, a Next fixture with tsconfig `paths`, a workspace and a CLI repo:

1. **dependency-cruiser with `@mizchi/mutator`.** Works, but needs `@swc/core` on TypeScript 7.0, reads one tsconfig only, and its mutator crashes on TypeScript 7.1. Rejected; kept as the fallback.
2. **fallow.** One binary for boundaries, cycles, dead code, a policy rule pack, `audit --base` and mutation. Needs no TypeScript API, so it runs on 7.0 and 7.1. Its mutation feature is MIT. Chosen.
3. **Stryker.** Crashes on TypeScript 7. On the watch list.

Other ADRs say "lint" and "format" without a tool name. This ADR owns the names, so a tool swap edits one record.

## Decision

### 1. The tools

1. Lint MUST run through oxlint with `oxlint-tsgolint` for type-aware rules, and format through oxfmt, one config each.
2. Type-aware lint MUST run once in `verify`, not in lint-staged, so a commit stays fast.
3. oxfmt MUST sort imports with its built-in option and set `printWidth: 120`.
4. ESLint, typescript-eslint and Prettier MUST NOT be installed.

### 2. TypeScript

1. TypeScript MUST be `>=7.0.2 <8`, unless a tool that needs the compiler API is present; then TypeScript 6 stays, with a notice.
2. An installed TypeScript MUST NOT be downgraded.

### 3. The graph tool

1. Boundaries, cycles, the base dependency rules and mutation MUST run through fallow; `fallow` and `fallow-type-aware` share one exact version.
2. Mutation MUST run behind the `test:mutation` script, so the tool can change behind one name.

### 4. Every tool excludes agent state

1. Every tool config MUST exclude `.agents/**`, `.claude/**` and `.worktrees/**`.

## Do's and Don'ts

### Do's

1. **DO** lint with `oxlint --type-aware` in `verify` and plain `oxlint --fix` in lint-staged. (Decision 1)
2. **DO** turn a wrong lint rule off in `.oxlintrc.json` behind an override glob, with its reason. (Decision 1)
3. **DO** keep TypeScript on 7 unless the notice named a compiler-API tool. (Decision 2)
4. **DO** call mutation through `npm run test:mutation`. (Decision 3)
5. **DO** add the three agent-state globs to every new tool config. (Decision 4)

### Don'ts

1. **DON'T** add a second linter or formatter beside these. (Decision 1)
2. **DON'T** install ESLint, typescript-eslint or Prettier. (Decision 1)
3. **DON'T** downgrade an installed TypeScript. (Decision 2)
4. **DON'T** call the mutation tool directly from a hook or a CI step. (Decision 3)

## Consequences

**Positive:**

1. **Speed:** lint and format take seconds on a cold run, so parallel agents do not time out.
2. **One record:** a tool swap edits this ADR only.
3. **TypeScript 7:** the native compiler is the default.

**Negative:**

1. **Young tools:** oxfmt is before 1.0 and the oxlint plugin layer is alpha; output can change between releases.
2. **Fewer plugins:** an ESLint-only rule needs an oxlint JS plugin or a rule of its own.

**Risks:**

1. **A tool release changes behaviour.** **Mitigation:** versions are `~` ranges (HDEP-002), so a minor bump is a reviewed change.
2. **fallow drops a feature.** **Mitigation:** dependency-cruiser with `@mizchi/mutator` is the recorded fallback, and `test:mutation` hides the tool.

## Compliance and Enforcement

1. **Generated config:** the CLI writes `.oxlintrc.json`, `.oxfmtrc.json` and the fallow config, and the `verify` script runs them.
2. **HCODE-002:** inline suppression of these tools fails `archgate check`.
3. **Review:** no second linter or formatter; no downgrade of TypeScript.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HCODE-002 No Suppression Directives](./HCODE-002-no-suppression-directives.md)
- [HDEP-002 Version Ranges](./HDEP-002-version-ranges.md)
- [HDEP-003 Dependency Graph Base](./HDEP-003-dependency-graph-base.md)
- [oxlint](https://oxc.rs/docs/guide/usage/linter) and [oxfmt](https://oxc.rs/docs/guide/usage/formatter)
- [fallow](https://fallow.tools/docs/)
