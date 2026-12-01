---
type: docs
title: 'typescript-ai-harness'
description: 'Project README — what the harness installs, how to run the CLI, and how the Integrations and governance fit together.'
---

# typescript-ai-harness

An interactive CLI that installs and updates a standard dev-tooling **harness** in
any Node/TypeScript project — so you stop re-deriving the same boilerplate by hand.

One command stands up [archgate](https://www.npmjs.com/package/archgate), oxlint
(type-aware), oxfmt, TypeScript 7, Vitest 5, Knip, Husky, and a Trivy CI scan, wires the `verify` scripts and git
hooks, and applies everything in a single pass. Re-run it any time to pull the latest version of the
harness — it updates in place without clobbering your project metadata.

- **One command, no install step** — `npx @hancrafted/typescript-ai-harness` pulls one small tarball with zero runtime dependencies.
- **Pick what you want** — a multiselect of nine integrations, each with its own sub-options.
- **Safe to re-run** — tool-owned configs are refreshed; your `package.json` is surgically merged, never overwritten.
- **Preview first** — `--dry-run` prints the full plan and touches nothing.
- **Scriptable** — `--yes` skips every prompt and applies the full harness with defaults.

---

## Requirements

- **Node.js** 24+ and **npm** (the tool assumes npm for installs and hooks).
- **git** — Husky wires git hooks, so the tool runs inside a git repository.

No global install and no build toolchain: `npx` pulls a single bundled file with zero
runtime dependencies and runs it directly — you don't need [tsx](https://www.npmjs.com/package/tsx)
or a compile step on your machine.

---

## How to use

### 1. Run it in your project

From the root of the project you want to set up:

```bash
npx @hancrafted/typescript-ai-harness
```

If the directory has no `package.json`, the tool creates a minimal one for you first —
you don't need to run `npm init`.

### 2. Choose your integrations

The first question offers the **full harness (recommended)**: every integration below with its
recommended sub-options, and no further questions. Choose "Choose integrations and options"
instead to get a multiselect with **all of them preselected**; use the arrow keys +
<kbd>Space</kbd> to deselect any you don't want:

| Integration                                                                        | What it sets up                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **archgate** — deterministic ADR governance                                        | The harness ADR packs in the reserved `H*` domains, with their rules and the bundle manifest, under `.archgate/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| **oxlint** — type-aware linting                                                    | `.oxlintrc.json` with the clean-code rules + `oxlint-tsgolint` for type-aware rules                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **oxfmt** — formatting with import sorting                                         | `.oxfmtrc.json` (import sorting built in, no plugin)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **vitest** — testing                                                               | A minimal Vitest 5 `vitest.config.ts` (v8 coverage available)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **knip** — unused files, deps & exports                                            | A `knip.json` + the `knip` script, joined into `verify`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **mutation** — mutation testing (fallow)                                           | The `test:mutation` script, `fallow-type-aware` (same version as fallow) and `vite` as devDependencies, `vitest.mutation.config.ts`; the nightly gate job joins `nightly.yml`                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **markdown-harness** — frontmatter governance for agent-maintained docs            | A root `markdown-harness.config.yaml` (written once) for `docs/decision-records/`, `docs/agents/`, `.archgate/adrs/` and `GLOSSARY.md`, + the `check:docs` script, joined into `verify` and `verify:commit`. Other paths stay ungoverned.                                                                                                                                                                                                                                                                                                                                                                                                  |
| **agent docs** — docs/agents, AGENTS.md rules, CODING_STANDARDS.md, tracker labels | The `docs/agents/*` docs the engineering skills read (issue tracker, triage labels, domain, voice grilling; rewritten on every run), a managed block in `AGENTS.md` (rules + the decision-records and glossary override; your text around it stays), a `CLAUDE.md` that imports `AGENTS.md` (written once), `CODING_STANDARDS.md` listing the installed harness ADRs (with archgate), and the triage + `wayfinder:*` labels created with `gh`. When `gh` cannot reach the tracker, the summary prints the `gh label create` commands.                                                                                                      |
| **verify** — local CI plans with a test lock                                       | The `verify*` scripts and the harness package as a devDependency; `vitest.slow.config.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| **husky** — git hooks + commit verification                                        | Git hooks that call the `verify` plans                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **skills** — curated agent skills, drive set up                                    | A commit-pinned `skills-lock.json` restored into `.agents/skills` (`commit`, `to-review`, `cleanup`, `drive`, `learnings`, `markdown-harness` and the stable Matt Pocock set; the Matt Pocock plugin is not enabled), `yaml` as a dev dependency, `.worktrees/` and `.scratch/` in `.gitignore`, `docs/drive/*` from `drive setup`, and `.husky/commit-msg` from the `commit` skill's `setup-husky`. Needs network access and `sh` (Git Bash on Windows).                                                                                                                                                                                  |
| **github-ci** — CI and nightly workflows (GitHub Actions)                          | `.github/workflows/ci.yml` (jobs `static`, `unit`, `build`, `gate`; push to the detected default branch and every PR; older runs of a branch cancel, a run of the default branch never does; `node_modules` and the archgate binary cached; the build job runs only when `package.json` has a `build` script) and `nightly.yml` (the whole slow lane and the test budget; files a `needs-triage` issue when it fails). The workflows call the `verify static`, `verify unit` and `verify nightly` plans, so the harness package is a devDependency. Every step is one command or a Node script, never POSIX shell. Rewritten on every run. |
| **trivy** — vulnerability scanning (CI)                                            | A `.github/workflows/security.yml` Trivy scan (PR + weekly)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

### 3. Answer each integration's sub-options

Selected integrations then prompt you, one after another:

- **archgate** — which optional ADR packs to add. The core pack (`HADR`, `HCODE`, `HDEP`, `HTEST`) is always installed; the module-structure pack `HMOD` is off by default.
- **oxlint** — a pre-checked multiselect of five clean-code rules — `complexity`, `max-lines-per-function`, `max-params`, `max-depth`, `max-lines`. <kbd>Enter</kbd> accepts all; deselect any you don't want. Type-aware rules run through `oxlint --type-aware` (once, in `verify`); lint-staged runs oxlint without them.
- **oxfmt** — no sub-options. Import sorting is always on.
- **husky** — which hooks to install: **pre-commit** and **pre-push** are on by default. The `commit-msg` hook belongs to the `commit` skill (see **skills**).

### 4. Review the plan and confirm

Before anything is written, the tool prints a summary of every file it will write,
overwrite, merge, append, and install — then asks you to confirm. Nothing happens until
you say yes.

### Preview without changing anything

```bash
npx @hancrafted/typescript-ai-harness --dry-run
```

`--dry-run` runs the prompts and prints the full plan, then exits **without touching the
project**. Ideal for previewing an update.

### Non-interactive mode

```bash
npx @hancrafted/typescript-ai-harness --yes
```

`--yes` skips every prompt — the integrations multiselect and each integration's
sub-options — and applies the full preset: every integration,
the core ADR pack only (the optional HMOD pack presumes a module layout, so it stays opt-in), all five oxlint clean-code rules, husky's `pre-commit` + `pre-push` hooks. It still prints the plan
summary before applying, but never blocks for input. Combine with `--dry-run` to
preview the default plan non-interactively without applying it.

### Re-running = update

Running the tool again performs an **update from this repo as the single source of truth**:

- **Tool-owned config files** are overwritten with the latest canonical versions.
- **`package.json`** is surgically merged — only the tool's scripts are set/replaced; your
  name, version, dependencies, and own scripts are preserved.
- The merge is **idempotent** — a second run converges and won't keep churning `package.json`.

---

## What gets written

| Path                                                                                                 | On re-run                                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.oxlintrc.json`, `.oxfmtrc.json`, `vitest.config.ts`, `knip.json`, `.lintstagedrc.json`, `.husky/*` | **Overwritten** with the canonical version                                                                                                                              |
| `package.json`                                                                                       | **Surgically merged** — only the tool's scripts; everything else preserved                                                                                              |
| `.gitignore`                                                                                         | **Appended** (missing entries only); never overwritten                                                                                                                  |
| `tsconfig.json`                                                                                      | Written **only if absent**; never overwritten                                                                                                                           |
| `.archgate/*`                                                                                        | **Overwritten** with the harness ADR bundle (see below); retired harness ADRs are deleted; `.archgate/config.json` is **merged** (the `H*` domains and the base branch) |

### Scripts added to `package.json`

Only the scripts for the integrations you selected are added. The `verify*` scripts call the
`verify` subcommand of the installed harness package; no verify source is copied into your project:

| Script          | Provided by      | Command                                                                                                                     |
| --------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `test`          | vitest           | `vitest run`                                                                                                                |
| `test:watch`    | vitest           | `vitest watch`                                                                                                              |
| `lint`          | oxlint           | `oxlint --type-aware .`                                                                                                     |
| `format`        | oxfmt            | `oxfmt .`                                                                                                                   |
| `format:check`  | oxfmt            | `oxfmt --check .`                                                                                                           |
| `knip`          | knip             | `knip`                                                                                                                      |
| `check:docs`    | markdown-harness | `mh check && mh check --root .archgate --config .archgate/markdown-harness.config.yaml` (the second run only with archgate) |
| `verify`        | verify           | `typescript-ai-harness verify verify` (see below)                                                                           |
| `verify:quick`  | verify           | `typescript-ai-harness verify quick`                                                                                        |
| `verify:commit` | verify           | `typescript-ai-harness verify commit`                                                                                       |
| `verify:push`   | verify           | `typescript-ai-harness verify push`                                                                                         |
| `prepare`       | husky            | `husky` (wires hooks on install)                                                                                            |

### The `verify` subcommand (local CI for several agents)

`typescript-ai-harness verify <quick|commit|verify|push|static|unit|nightly|build> [--dry-run]` runs a plan of checks. A step
whose script or tool the project lacks is skipped and named, never failed. Pre-commit runs `commit`,
pre-push runs `push`.

| Plan      | Steps                                                                                                                                                                                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `quick`   | oxlint, format check, tsc, tests for changed files                                                                                                                                                                                                                                               |
| `commit`  | preflight, lint-staged, archgate, `check:docs`, tsc, tests for changed files                                                                                                                                                                                                                     |
| `verify`  | preflight, archgate, `check:docs`, format, then oxlint (type-aware), tsc, the whole fast suite, knip, boundaries                                                                                                                                                                                 |
| `push`    | `verify`, then the slow lane (`vitest.slow.config.ts`) for code changed since the merge-base with the default branch, the `test:mutation` script when it exists, the build script and then the build lane (`vitest.build.config.ts`) when a push to the default branch or a build input needs it |
| `static`  | the CI `static` job: archgate, `check:docs`, format, then oxlint, tsc, knip, boundaries (no tests, no preflight)                                                                                                                                                                                 |
| `unit`    | the CI `unit` job: the whole fast suite, with the budget                                                                                                                                                                                                                                         |
| `build`   | the CI `build` job, after `npm run build`: the build lane (`*.build.test.ts`, `vitest.build.config.ts`; none is fine)                                                                                                                                                                            |
| `nightly` | the nightly job: the whole slow lane (none is fine) beside the fast suite for the budget                                                                                                                                                                                                         |

- **Lanes.** A docs-only change (Markdown only) runs just the docs lane (archgate, `check:docs`, format) in the commit and push plans.
- **Test lock.** Test suites hold a lock in the git common directory, so agents in several worktrees queue instead of overloading the machine. A dead holder is detected with a Node process check, and a holder that stops touching its owner file is stale. Works on Windows, Linux and macOS.
- **Preflight.** Fails with a fix on a symlinked or missing `node_modules`, missing husky hooks, `core.bare=true`, `core.symlinks=false`, or `.claude/rules` entries that are not real links.
- **Load.** Test workers and timeouts adapt to the CPU load (CI uses all cores but one).
- **Budget.** A fast test over 3 s fails the run and is named (`testBudgetMilliseconds` in `harness.config.json`); move it to `*.slow.test.ts`.
- **Config.** `harness.config.json` keys: `baseBranch`, `buildScript`, `buildGlobs`, `testBudgetMilliseconds`, `extraVerifySteps` (`[{ name, command, args?, plans?, lane? }]`), `mutationMinScore` (nightly gate, default 60), `mutationTimeBudgetSeconds` (pre-push cap, default 300).

### The `mutation` subcommand

`typescript-ai-harness mutation [--gate]` (the `test:mutation` script) runs `fallow mutation` with the type filter
(`--type-aware --typecheck`, so mutants that do not compile are not counted as survivors).

- **Pre-push (no flag, advisory).** Mutates the code changed since the merge-base with the default branch, stops starting mutants after the cap (default 300 s) and reports. It never blocks the push: a low score, the cap and a failing tool are all reported only. It does not run in PR CI.
- **Nightly (`--gate`).** Mutates the whole codebase with no cap and exits 1 under `mutationMinScore`. A failure files the nightly issue.
- **Shared cache.** fallow keys each mutant result by the mutated code and the tests, so the cache is kept in the git common directory (`harness-cache/fallow`), which every worktree shares: the second worktree reuses the results of the first. In CI the cache is `.fallow/`, restored by the nightly job.
- **Mutation lock.** Runs of several worktrees queue on their own lock (`harness-locks/mutation.lock`), apart from the test lock, so a long mutation run does not block other agents' test runs. A pre-push run that waits past its cap gives up and does not block.

**trivy** stays out of `verify`: it's a standalone binary (no npm install), so it ships as a
CI-only `.github/workflows/security.yml` scan rather than a local script.

Formatting/autofix is scoped to staged files (fast); correctness always runs on the whole
repo (so a staged change can never commit a red tree).

---

## Known limits

- **Distribution.** Published to npm as `@hancrafted/typescript-ai-harness` — a single
  bundled file with **zero runtime dependencies**. Contributors still run the source
  directly through [tsx](https://www.npmjs.com/package/tsx) via the git-spec dev inner
  loop; only the _published_ `bin` points at the bundle.
- **Greenfield only.** On a project that already has a harness or toolchain, the CLI stops before
  any write and points to the `harness-update` skill (see "Update an existing project").
- **Known limits.** 0.2.0 supports GitHub (or no remote), npm, husky and Node `>=24 <25 || >=26`,
  on Windows, Linux and macOS. pnpm, yarn, bun, GitLab and Bitbucket stop with a message. The
  skills setup needs network access and `sh` (Git Bash on Windows). TypeScript 7 is the default;
  a project with a tool that needs the compiler API (ts-jest, typedoc, vue-tsc, Angular, Next,
  tsup `dts`) gets TypeScript 6 and a notice. HMOD (module structure) is opt-in.
- **Harness ADR packs.** The archgate integration copies the harness ADRs from this repo's
  core bundle. They live in reserved domains — `HADR-` (ADRs), `HCODE-` (code), `HDEP-`
  (dependencies), `HTEST-` (tests) and the optional `HMOD-` (module structure) — so they never
  clash with your own `GEN-`, `ARCH-` or `FE-` ADRs. Each ADR is a `.md`, plus a `.rules.ts` and
  `.rules.test.ts` when it has rules. `.archgate/harness-bundle.json` (the bundle manifest) lists
  every harness ADR; a run deletes harness ADRs the manifest no longer lists, and their
  `.claude/rules` links, and never touches your ADRs. Project values (source globs, exemptions,
  the JSDoc allowlist, zones) come from `harness.config.json`, which is written once.
- **Deselecting HMOD.** Deselecting HMOD on a later run does not delete its ADRs; only a manifest
  drop does. The `harness-update` skill handles it.
- **Pre-push mutation.** Without a merge-base with the default branch, the pre-push mutation run
  mutates everything, bounded by `mutationTimeBudgetSeconds`.
- Deferred: an adaptation skill that fits the generic templates to a project's actual layout,
  and full Keep-a-Changelog commit-body validation.

## Update an existing project

The CLI sets up new projects only. On an existing harness or toolchain (a 0.1.x harness,
an ESLint config, `typescript-eslint`, `.archgate/`) it stops before any write. Move such a
project with the `harness-update` agent skill, which is versioned with the CLI:

```bash
npx skills add hancrafted/typescript-ai-harness --skill harness-update
```

Then ask your agent to update the harness. The skill renders the greenfield harness for your
project into a temporary folder (`npx @hancrafted/typescript-ai-harness@<version> render <dir>`
writes `<dir>/target/` and an ownership report, `<dir>/report.json`), removes ESLint and
Prettier, retires the 0.1.x ADRs (`GEN-001-adr`, `GEN-002-adr-symlink-claude-rules`), merges
the managed blocks, hooks and `.claude/settings.json`, and fixes or records the findings until
`npm run verify` is green. It keeps your ADRs, your text outside `harness:begin`/`harness:end`
markers and your `harness.config.json` values. Run it again after you edit `zoneGlobs`, to
regenerate the fallow config.

---

## Development

This repo **self-hosts** — it installs and updates its own harness, so the tool is
continuously exercised against a real project (itself).

```bash
npm install        # install the harness devDependencies
npm run verify     # the verify plan: archgate, docs, oxfmt, oxlint, tsc, vitest, knip, fallow boundaries
npm test           # vitest run
npm run format     # oxfmt .
npm run knip       # unused files / deps / exports (also shipped to targets as the knip integration)
npm run build      # bundle src/cli.ts -> dist/cli.mjs (the published bin)
npm run smoke      # boot-smoke the built bundle (--dry-run --yes); run after build
```

### Layout

```
bin/typescript-ai-harness.mjs      # launcher: registers tsx, imports src/cli.ts
src/
  cli.ts                      # interactive @clack/prompts layer -> answers
  run.ts                      # run(answers, {cwd, exec}) — the core seam
  plan.ts                     # buildPlan() -> declarative Action[]
  apply.ts                    # the single executor for every Action
  package-json.ts             # surgical, idempotent package.json merge
  summary.ts                  # renders the plan for the confirm prompt / --dry-run
  integrations/
    registry.ts               # explicit static array of the nine integrations
    <id>/index.ts             # each Integration (id, deps, promptSubOptions, plan)
    <id>/template.ts          # co-located config template(s)
```

### Adding to the harness

- **A new sub-option** — extend one integration's `promptSubOptions()` and `plan()`.
- **A new integration** — add one folder under `src/integrations/` and one line in
  `registry.ts`. Nothing else changes.

### How it's tested

Behaviour is tested through the single seam `run(answers, { cwd, exec })`: tests inject a
resolved set of answers (bypassing the interactive prompts) and a stub `exec` (so tests never
shell out or hit the network), then assert the harness a target ends up with — files
materialized, `package.json` after merge, and which external commands were invoked.

```bash
npm test
```

A second seam, the **boot-smoke**, spawns the _built_ bundle as a subprocess with
`--dry-run --yes` and asserts a clean exit and a coherent plan preview — the only check
that exercises the published artifact rather than source. It runs after `npm run build`
(never inside `verify`, which builds nothing):

```bash
npm run build && npm run smoke
```

### CI/CD pipeline

Three GitHub Actions workflows split CI **one concern per file** (ADR-0009), each with its
own trigger and its own least-privilege token:

| Workflow           | Concern     | Runs on                               | What it does                                                                                                                                                                                                                          |
| ------------------ | ----------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **`ci.yml`**       | Correctness | push to `main` · every PR             | `verify` as one **named step per check** (in cheapest-/likeliest-to-fail-first order — `verify static` → `verify unit` → `build`, then `bundle` and `e2e`, gated by `gate`), then `build` + `boot-smoke` of the bundle. Node 24 only. |
| **`security.yml`** | Security    | every PR · **weekly** (Mon 03:00 UTC) | A **Trivy** filesystem scan — vulnerable deps, leaked secrets, misconfig. Reports all severities, **fails on HIGH/CRITICAL**. No `npm ci`, so it runs in parallel with `verify`.                                                      |
| **`publish.yml`**  | Release     | `v*` git tag                          | Re-runs `verify` **and** the Trivy gate, then `build` + `npm publish` with provenance. A release is a strict superset of the merge gate.                                                                                              |

The organising rule: **deterministic checks** (`oxfmt`, `oxlint`, `tsc`, `vitest`, `knip`,
`archgate` — same source in, same result out) run on push, PR, and release; the **time-varying
security scan** (its verdict depends on an external CVE feed) concentrates on PRs, at release,
and on a weekly schedule — never on a work-in-progress push, so the inner loop stays fast. The
weekly run still catches a newly-disclosed CVE in an otherwise-unchanged dependency when nobody
is pushing. Feature branches with no open PR get no CI by design — open the PR to get the gate.

> The build/publish plumbing is repo-local release tooling and is **not** shipped into target
> projects (ADR-0003). Targets receive the harness, not these workflows.

### Releasing

Releases are cut manually — bump, tag, push. The tag is what triggers `publish.yml` (above). To
release:

```bash
npm version <patch|minor|major>   # bumps package.json and creates the vX.Y.Z tag
git push --follow-tags            # pushes the commit and the tag -> triggers publish.yml
```

The package stays in `0.x` until the CLI surface is deliberately declared stable. Publishing
uses npm **trusted publishing** (OIDC) — no token, nothing to rotate: CI authenticates via
the workflow's `id-token` and provenance is attached automatically. This requires a one-time
setup on npmjs.com — configure a trusted publisher for the package (this repo + `publish.yml`)
— and, because OIDC cannot create a not-yet-published package, a one-time manual publish of a
`0.0.0` placeholder with interactive 2FA to bootstrap it (see ADR-0009).

---

## License

MIT
