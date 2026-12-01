---
type: agents-md
title: 'Agent instructions'
description: 'Canonical agent instructions for this repo — commit conventions, skills, tech stack, and the agent-skill docs index; imported by CLAUDE.md.'
---

# Typescript AI Harness

This project provides an interactive CLI Tool to setup basic harness libraries to any projects to reduce the boilerplate code for AI projects.
The core workflow

1. develop, test and verify harness layers in this repo
2. add to cli as template or assets
3. dogfood the cli in this repo
4. repeat 1 until the next harness version is ready to be released
5. release via `v*.*.*` tags on github, which will publish to npm @hancrafted/typescript-ai-harness

## Rules

1. Do not auto-include yourself in the commit message.
2. Sessions with `/wayfinder` and `/grill-with-docs` or `grilling` skills should adhere to these formating rules
   1. There can be a response to previous decision or a introduction section, but always formulate wh-question before the list of numbered options.
   2. Provide Recommendation at the end and the reason why
   3. Talk in ASD-STE100 Simplified Technical English, and use the ubiquitous language from `GLOSSARY.md`. Use a inverted pyramid style to convey information.

## Commits

1. **Commits** Make atomic commits using Conventional Commits v1.1.0 format `[feat, fix, docs, refactor, chore](scope): <short summary in present tense>`
2. **Commit Body** Use the optional commit body to explain the why and how of the change (not the what)by using the Keep a Changelog v1.1.0 categories (Added, Changed, Deprecated, Removed, Fixed, Security) to clearly group the impacts.
3. **Commit Scope** Keep changes scoped to the domain you are working on.
4. **Commit Trail** Use `Source: [URL to Github Issue] | [Prompt causing commit]` at the end of commit body, to make tracing back easy.

Example

```
doc(README): align root README.md with the agent skills documentation

## Changed
- Update `README.md` to align with the agent skills documentation.
```

## Skills

This project uses the curated, pinned skill set of `skills-lock.json`, mostly [Matt Pocock's skills](https://github.com/mattpocock/skills). Run `npm run skills:refresh` before each release to move the pins.

## Tech Stack

TypeScript 7 (`~7.0.2`, the native compiler) and NodeJs. The build is `tsup` without type declarations (`dts: false`), so nothing here needs the TypeScript compiler API. Lint is oxlint (type-aware), format is oxfmt, tests are Vitest 5, unused code is knip, boundaries and mutation are fallow.

## ADR governance

Two ADR systems coexist, deliberately:

- `docs/decision-records/` — design ADRs from `/domain-modeling` (prose; the _why_ behind decisions), created lazily during grilling/design sessions.
- `.archgate/adrs/` — archgate governance ADRs (`*.md` + executable `*.rules.ts`); the deterministic enforcement layer read by `archgate check`.

**For now they are separate entities.** End state: archgate ADRs are the single source of truth for ADRs — they both steer the LLM and enforce deterministic governance via `rules.ts`. Design ADRs in `docs/decision-records/` are converted into archgate ADRs later; until conversion, `docs/decision-records/` holds the canonical design record. Do not conflate the two homes.

This repo ships the optional `HMOD` pack but does not adopt it: the CLI source is flat, so `adrExemptions` keeps `HMOD-001` off `src/**`. That exemption is permanent, not a backlog item.

<!-- harness:begin -->

## Harness rules

- Commit with `/commit`. Build features and fix bugs with `/tdd`, test first.
- Run `npm run verify` before you finish: it runs the checks CI runs.
- Worktrees, branch names and handoffs (any work with more than one agent): the `/drive` skill. Its project state is `docs/drive/`.
- Coding standards: `CODING_STANDARDS.md` lists the harness ADRs in `.archgate/adrs/`. They are binding, and `archgate check` enforces their rules.
- Grilling rounds (`/grilling`, `/grill-with-docs`, `/wayfinder`): read `docs/agents/grilling-format.md` first; it overrides the round format of the skill. In a voice session, read `docs/agents/grilling-voice.md`.

## Decision records and glossary

When `/domain-modeling` or another engineering skill says "ADR" or `docs/adr/`, it means a decision record. Write it to `docs/decision-records/` with the frontmatter `type: decision-record` and `title`. Keep `type: glossary` in the frontmatter of `GLOSSARY.md`. Engineering skills never write into `.archgate/adrs/`. See `docs/agents/domain.md`.

## Agent skills

- **Issue tracker**: GitHub Issues through the `gh` CLI. See `docs/agents/issue-tracker.md`.
- **Triage labels**: the default vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.
- **Domain docs**: single-context, one `GLOSSARY.md` and `docs/decision-records/` at the repo root. See `docs/agents/domain.md`.

<!-- harness:end -->
