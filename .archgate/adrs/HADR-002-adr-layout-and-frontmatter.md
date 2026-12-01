---
type: adr
id: HADR-002
title: 'ADR Layout and Frontmatter'
domain: harness-adr
rules: true
files: ['.archgate/adrs/**', '.archgate/config.json']
paths: ['.archgate/adrs/**']
description: 'Where ADR files sit and what their frontmatter declares: a flat .archgate/adrs/, the required keys led by type: adr, a registered domain, and inline glob lists.'
---

# ADR Layout and Frontmatter

## Context

archgate finds an ADR by its frontmatter and runs its rules by the `files:` glob. A misnamed or nested file can still act, but no contract rule sees it. A missing `files:` widens the rules to the whole project. A block-style glob list parses as empty in the line-based readers, so a scope silently disappears. markdown-harness reads `type` and `title` to govern the ADR folder.

## Decision

### 1. Flat folder (📜 Rule: `adr-governed-files`)

1. `.archgate/adrs/` MUST hold only top-level `<PREFIX>-<NNN>-<slug>` files: `.md`, `.rules.ts` or `.rules.test.ts`.
2. Every rules file and rules test MUST have its backing `.md`.

### 2. Frontmatter keys (📜 Rule: `adr-frontmatter`)

1. Frontmatter MUST lead with `type: adr` and declare non-empty `id`, `title`, `domain`, `rules`, `files` and `description`; `paths` is optional.
2. `id` MUST match the filename prefix, and `domain` MUST be a built-in or a domain registered in `.archgate/config.json`.
3. `rules` MUST be `true` exactly when a sibling `.rules.ts` exists.
4. `files:` selects what the rules inspect; `paths:` selects which reads load the ADR. The two MAY differ.

### 3. Inline globs (📜 Rule: `adr-glob-inline`)

1. `files:` and `paths:` MUST be inline YAML flow lists, for example `files: ['src/**']`.

## Do's and Don'ts

### Do's

1. **DO** keep every ADR file at the top of `.archgate/adrs/`. (Decision 1, 📜 Rule: `adr-governed-files`)
2. **DO** open frontmatter with `type: adr` and declare every required key. (Decision 2, 📜 Rule: `adr-frontmatter`)
3. **DO** register a new domain with `archgate adr domain add <name> <PREFIX>` before you use it. (Decision 2)
4. **DO** write `files:` and `paths:` as inline flow lists. (Decision 3, 📜 Rule: `adr-glob-inline`)

### Don'ts

1. **DON'T** put notes, subfolders or a rules file without its `.md` in `.archgate/adrs/`. (Decision 1)
2. **DON'T** omit `files:`; archgate then runs the rules on every file. (Decision 2)
3. **DON'T** write a glob list in block style. (Decision 3)

## Consequences

**Positive:**

1. **Every ADR is visible:** no file acts outside the contract.
2. **Scoped rules:** `files:` keeps a rule off files it has no reason to judge.
3. **Governed docs:** `type` and `title` let markdown-harness check the ADR folder.

**Negative:**

1. **Fixed form:** the frontmatter allows no style variation.

**Risks:**

1. **archgate adds a frontmatter key.** **Mitigation:** the rule checks only the keys it names; an unknown key passes.

## Compliance and Enforcement

1. **Rules** (archgate, error): `adr-governed-files`, `adr-frontmatter`, `adr-glob-inline`.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HADR-001 ADR Content](./HADR-001-adr-content.md)
- [HADR-005 ADR Symlink for Claude Code Rules](./HADR-005-adr-symlink-claude-rules.md)
- [archgate ADR format](https://cli.archgate.dev/) — frontmatter fields and custom domains.
