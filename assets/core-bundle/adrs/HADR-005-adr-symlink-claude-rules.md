---
type: adr
id: HADR-005
title: 'ADR Symlink for Claude Code Rules'
domain: harness-adr
rules: true
files: ['.archgate/adrs/*.md', '.claude/rules/*.md']
paths: ['.archgate/adrs/*.md']
description: 'Each ADR with a non-empty paths: has a real .claude/rules symlink, so Claude Code loads it on a matching read; no link without a scope, and no orphan.'
---

# ADR Symlink for Claude Code Rules

## Context

Claude Code loads a file from `.claude/rules/` into context when the agent reads a file that the rule's `paths:` matches. A symlink from `.claude/rules/` to the ADR gives that channel with no build step and no copy to keep fresh. A copied body freezes and still passes every presence check. archgate resolves symlinks when it reads, so a rule cannot tell a copy from a link.

## Decision

### 1. One link per scoped ADR (📜 Rule: `adr-claude-rules-symlink`)

1. Every ADR with a non-empty `paths:` MUST have `.claude/rules/<basename lowercased>` that points to it.
2. An ADR with an empty or absent `paths:` MUST NOT have a link.
3. An ADR-named entry under `.claude/rules/` without its scoped ADR MUST NOT stay.

### 2. Real links

1. The entry MUST be a real symlink, never a copied body. On Windows this needs Developer Mode and `git config core.symlinks true`.
2. A deleted ADR or a dropped `paths:` MUST remove its link in the same change.

## Do's and Don'ts

### Do's

1. **DO** link each scoped ADR into `.claude/rules/` with its basename in lower case. (Decision 1, 📜 Rule: `adr-claude-rules-symlink`)
2. **DO** edit the ADR, never the link. (Decision 2)
3. **DO** remove the link in the change that deletes the ADR. (Decision 2)

### Don'ts

1. **DON'T** copy an ADR body into `.claude/rules/`. (Decision 2)
2. **DON'T** link an ADR that has no `paths:`. (Decision 1)

## Consequences

**Positive:**

1. **Steering at read time:** the governing ADR reaches context before a commit gate can reject.
2. **No drift:** a link cannot differ from its target.
3. **No orphans:** an entry without its ADR fails the check.

**Negative:**

1. **Presence only:** the rule cannot see whether an entry is a link or a copy.

**Risks:**

1. **Windows checks links out as plain files.** **Mitigation:** the preflight of the `verify` subcommand fails on `core.symlinks=false` and on entries that are not real links.

## Compliance and Enforcement

1. **Rule** `adr-claude-rules-symlink` (archgate, error).
2. **Preflight** (`verify`): every `.claude/rules/` entry is a real symlink (§2).
3. **Review:** each link points to its own ADR.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HADR-002 ADR Layout and Frontmatter](./HADR-002-adr-layout-and-frontmatter.md)
- [Claude Code memory and `.claude/rules`](https://code.claude.com/docs/en/memory) — the loading mechanism.
