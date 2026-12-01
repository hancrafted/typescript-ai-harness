---
type: adr
id: HADR-001
title: 'ADR Content'
domain: harness-adr
rules: true
files: ['.archgate/adrs/*.md']
paths: ['.archgate/adrs/**']
description: 'What an ADR holds: one decision, no project-specific prose, project values in harness.config.json, and a size budget.'
---

# ADR Content

## Context

An ADR is loaded into agent context each time an agent reads a file that the ADR's `paths:` matches. A long ADR costs tokens on every read. An ADR that holds several decisions forces the agent to read all of them to apply one. An ADR that names one project's folders, issues or people cannot move to a second project without an edit, and the edits drift.

Options:

1. **One large ADR per area.** Few files, but every read pays for every decision in the area.
2. **One decision per ADR, project values in prose.** Small files, but each project forks the text.
3. **One decision per ADR, project values in `harness.config.json`.** Small and portable files; the rules read the values. Chosen.

## Decision

### 1. One decision

1. An ADR MUST hold one decision: one constraint that a reviewer can apply without the other ADRs.
2. When a decision grows a second, independent constraint, the second MUST move to its own ADR.

### 2. Portable prose

1. An ADR MUST NOT name a project, a repository, an issue, a person or a date.
2. A value that differs between projects (source globs, exemptions, zones, the base branch) MUST live in `harness.config.json`. The ADR names the key; its rules read the value.

### 3. Size budget (📜 Rule: `adr-size-budget`)

1. An ADR markdown file MUST stay under 12,000 characters, counted in code points.

## Do's and Don'ts

### Do's

1. **DO** split an ADR when it holds two constraints that apply on their own. (Decision 1)
2. **DO** put a project value in `harness.config.json` and name its key in the ADR. (Decision 2)
3. **DO** keep each ADR under the character budget. (Decision 3, 📜 Rule: `adr-size-budget`)
4. **DO** write one-line imperatives before explanation.

### Don'ts

1. **DON'T** write a project name, issue link, person or date into an ADR. (Decision 2)
2. **DON'T** copy a project value (a folder, a glob) into ADR prose. (Decision 2)
3. **DON'T** add an exemption for one ADR from the size budget. (Decision 3)

## Consequences

**Positive:**

1. **Low context cost:** each read loads one small decision.
2. **Portable:** the same ADR file works in every project that has a `harness.config.json`.
3. **Updatable:** the CLI can overwrite a harness ADR because no project edits its text.

**Negative:**

1. **More files:** one decision per ADR gives more ADRs to list and link.
2. **Indirection:** a reader must open `harness.config.json` to see a project's value.

**Risks:**

1. **A project edits a harness ADR in place.** The next CLI run overwrites the edit. **Mitigation:** project values live in `harness.config.json`, which the CLI never overwrites; a project decision goes in a project ADR in a non-reserved domain.

## Compliance and Enforcement

1. **Rule** `adr-size-budget` (archgate, error): every `.archgate/adrs/*.md` file.
2. **Review:** one decision per ADR (§1) and portable prose (§2).

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HADR-002 ADR Layout and Frontmatter](./HADR-002-adr-layout-and-frontmatter.md)
- [HADR-003 ADR Body Shape](./HADR-003-adr-body-shape.md)
- [archgate](https://archgate.dev/) — ADR discovery and the rule model.
