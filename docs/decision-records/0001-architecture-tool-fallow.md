---
type: decision-record
title: 'Architecture tool: fallow for boundaries and mutation'
---

# Architecture tool: fallow for boundaries and mutation

Status: proposed. A human must approve this decision (ticket #93).

## Context

Harness 0.2.0 needs one tool for architecture boundaries and one for mutation testing (epic #92). The two stacks under test:

- **fallow 3.51**: one Rust binary. It covers boundaries, cycles, dead code, a policy rule pack, `audit --base` and mutation.
- **dependency-cruiser 18.9 (swc parser) with `@mizchi/mutator` 0.5.5**: two packages and an extra `@swc/core`.

The spike ran both stacks on a copy of content-library (2,864 files, TS 7.1.0-beta, Vitest 5.0.3), on a generated Next fixture with tsconfig `paths` (TS 7.0.2, Vitest 5.1.2), on a two-package workspace fixture, and on a copy of this repo (moved to TS 7.0.2, Vitest 5.1.2). The user set the rule: fallow wins unless the spike finds a real blocker.

## Decision

Use **fallow** for boundaries, cycles, the base dependency rules, the HMOD `pure` rule and mutation. The spike found no blocker.

The harness installs `fallow` and `fallow-type-aware` at the same exact version. The `test:mutation` script wraps `fallow mutation`.

## Considered Options

1. **fallow (chosen).** One tool. Free. Runs on TS 7.0 and 7.1 because it does not use the TypeScript API. Resolves `paths` per package in a workspace. `audit --base` gates boundary findings.
2. **dependency-cruiser 18.9 with `@mizchi/mutator` (rejected).** It works, and it stays the fallback. Reasons for the rejection:
   - Needs `@swc/core` on TS 7.0. Without it, depcruise cruises 0 modules, prints a notice and exits 0.
   - Reads only one tsconfig, so per-package `paths` in a workspace stay unresolved.
   - `--affected <rev>` did not gate the boundary violation of a changed file in the probe (it cruised the changed file with 0 dependencies and reported nothing).
   - `@mizchi/mutator` 0.5.5 crashes on TS 7.1.0-beta in its default type-check mode. It imports `typescript/unstable/sync`, and 7.1 exports `typescript/sync`.
   - Two packages and a second TypeScript copy (`typescript@6.0.3` through `@mizchi/test-impact`).
   - Slower on content-library (see Evidence).
3. **Stryker.** Stays on the watch list. Stryker 10.1 crashes on TS 7 (#6110, #6111).

## Evidence

### Acceptance criteria

| Criterion                               | fallow                                                                                                                                                                                        | dependency-cruiser + mutator                                                                                                             |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| No cycles                               | `circular-dependencies` found both seeded cycles, one through a test file                                                                                                                     | `no-circular` found both                                                                                                                 |
| No orphans                              | `unused-files` (unreachable from an entry). Stricter, needs `entry`                                                                                                                           | `no-orphans` (no edges)                                                                                                                  |
| No production import of devDependencies | `dev-dependencies-in-production` found the seeded import                                                                                                                                      | `not-to-dev-dep` found it                                                                                                                |
| No unresolvable imports                 | `unresolved-imports` (alias) and `unlisted-dependencies` (package) found both                                                                                                                 | `not-to-unresolvable` found both                                                                                                         |
| No source import of tests               | A `tests` zone with no `allow` from other zones found it                                                                                                                                      | `not-to-test` found it                                                                                                                   |
| HMOD `pure` (no builtins)               | Rule pack `banned-import` with 92 specifiers (46 builtins, each bare and `node:`), generated from `node:module`. Found `node:fs`, `path`, `fs/promises`                                       | Rule `to.dependencyTypes: ['core']` plus a builtin regex. Found the same three                                                           |
| Type-only import rules                  | `allowTypeOnly` per zone worked. A type-only import of a devDependency raised no finding                                                                                                      | `dependencyTypesNot: ['type-only']` worked. Same result for the devDependency                                                            |
| TS 7 `paths`                            | Works on 7.0.2 and 7.1.0-beta. No TS API needed                                                                                                                                               | Works with the swc parser and `@swc/core`. Breaking the alias raised unresolved errors, so the config is read                            |
| Workspaces                              | `@ws/core` and per-package `paths` (`~/*`, `@app/*`) resolved                                                                                                                                 | `@ws/core` resolved. Per-package `paths` unresolved under one root tsconfig (also on TS 6.0.3)                                           |
| Mutation, TS 7 and Vitest 5             | Ran on 7.0.2 + 5.1.2, 7.1.0-beta + 5.0.3. `--type-aware --typecheck` type-checks survivors                                                                                                    | Ran on 7.0.2 + 5.1.2 and filtered non-compiling mutants up front (19 of 75 in this repo). Crashes on 7.1.0-beta without `--no-typecheck` |
| `audit --base` gates boundaries         | Yes. Verdict `fail`, exit 1, for a new boundary violation, boundary coverage gap, policy violation and cycle. Findings already on the base are `inherited` and do not fail (`gate: new-only`) | Not equal. `--baseline` and `--ignore-known` hold known violations                                                                       |
| fallow mutation licence                 | MIT. Mutation ran with no licence (`fallow license status`: not found). The licence covers only continuous runtime-coverage monitoring                                                        | MIT                                                                                                                                      |

### Time per lane (content-library, 14 cores, macOS)

| Lane                                                      | fallow                                           | dependency-cruiser + mutator                                         |
| --------------------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------- |
| Boundaries and cycles                                     | 0.2 s warm, 0.6 s cold (13 zones)                | 2.2 to 2.6 s (45 rules, 3,509 modules)                               |
| Dead code, dupes, health and architecture (bare `fallow`) | 1.4 s warm, 1.9 s cold                           | not applicable                                                       |
| PR gate on changed code                                   | `audit --base`: 1.8 s warm, 2.0 s cold           | `--affected` (see Considered Options)                                |
| Mutation, 5 changed files, whole suite excluding `docs/`  | 18 s cold, 1.7 s warm (161 mutants, score 90.1%) | 84 s cold with `--no-typecheck`, 9 s warm (255 mutants, score 91.8%) |
| Fast test suite, for scale                                | 23 s                                             | 23 s                                                                 |

The mutation lanes mutate different sets, so the scores compare only in size. Mutator runs the whole suite in its dry run (661 files, 34 s). In this repo, both tools ran in about 3 to 5 s.

### Pre-push needs

Both tools cap the run with a time budget (`--time-budget 4s` for fallow, `--time-budget 5` for mutator) and both exit 0 at the cap, with the unrun mutants marked pending. Both gate on a minimum score (`--min-score`, exit 1 for fallow; `--threshold-break`, exit 2 for mutator).

- Mutator has `--shared-cache` for worktrees through the Git common directory. Fallow keeps its cache in `.fallow/` inside the project, and `FALLOW_CACHE_DIR` can move it. Sharing the fallow mutation cache between worktrees is not proven. Ticket #104 must test it.
- Fallow refuses to run mutation on a dirty worktree unless `--allow-dirty` is set. `.fallow/`, `.mutator/` and `.vitest/` must be in `.gitignore`.
- Vitest 5 needs `vite` as a direct devDependency. Without it, both tools fail with `Cannot find package 'vite'`.

### archgate 0.62 domain prefixes

Accepted. The command is `archgate adr domain add <name> <PREFIX>` (not `archgate domain add`). All five registered, were stored in `.archgate/config.json` under `domains`, and `archgate adr create` then produced `HADR-001` and `HMOD-001`, which `archgate adr list` shows with the new domains.

| Name             | Prefix  |
| ---------------- | ------- |
| `harness-adr`    | `HADR`  |
| `harness-code`   | `HCODE` |
| `harness-dep`    | `HDEP`  |
| `harness-test`   | `HTEST` |
| `harness-module` | `HMOD`  |

Domain names must be lowercase kebab-case. A later `archgate check` failed only on this repo's own GEN-001 shape rules (the generated stub lacks the six sections), not on the prefix. The CLI must write the `domains` map before it installs a harness ADR.

## Consequences

Gaps in fallow and their handling:

1. **Rules are glob zones.** There are no regex capture groups, so a rule such as "a slide folder imports only itself" needs an `autoDiscover` zone. An `autoDiscover` zone makes each child folder its own zone, and an empty allowlist means the zone imports only itself.
2. **A file belongs to the first matching zone.** Put narrow zones (for example `tests`) first.
3. **`pure` needs a generated list.** The rule pack does not accept `node:*`. A script writes the list from `node:module`, and it must be regenerated when Node adds a builtin. In the probe, a file with only a type-only builtin import was not flagged, which suits a runtime rule.
4. **Orphans mean unreachable.** fallow reports a file that no entry point reaches. Next entry points come from its plugin. Other layouts need `entry`.
5. **CSS imports are graph edges.** content-library has 3 boundary hits on CSS imports that its depcruise config excludes. A zone for the CSS files or an `ignorePatterns` entry fixes it.
6. **Hidden folders are skipped.** `.archgate/` is not analysed unless it is added to `entry` or `ignorePatterns` is set.
7. **`allowUnmatched` globs match one folder level** unless they use `**`.
8. **Windows and macOS are untested here.** fallow ships Windows binaries (`win32-x64-msvc`, `win32-arm64-msvc`). Ticket #104 must prove both tools in the Windows CI job.
9. **Fallback.** If a later blocker appears, switch to dependency-cruiser 18.9 with `@swc/core` and `@mizchi/mutator`, and keep `test:mutation` as the only entry point (epic story 27).

Suppression directives (`// fallow-ignore-*`) exist, so HCODE-002 bans them and exceptions live in config.
