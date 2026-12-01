---
type: adr
id: HADR-003
title: 'ADR Body Shape'
domain: harness-adr
rules: true
files: ['.archgate/adrs/*.md', '.archgate/adrs/*.rules.ts']
paths: ['.archgate/adrs/**']
description: "The body every ADR carries: six canonical sections, numbered Decision anchors, numbered Do's and Don'ts blocks, and rule markers on both sides."
---

# ADR Body Shape

## Context

An agent finds a constraint faster when every ADR has the same sections in the same order. A pointer such as `HADR-003 §2` resolves only when Decision anchors are numbered. A rule that no prose names is invisible to the author, and prose that names a rule that does not exist states a check that never runs.

## Decision

### 1. Six sections (📜 Rule: `adr-required-sections`)

1. Every ADR MUST carry the H2 headings `## Context`, `## Decision`, `## Do's and Don'ts`, `## Consequences`, `## Compliance and Enforcement` and `## References`.

### 2. Numbered Decision (📜 Rule: `adr-numbered-decision`)

1. Decision anchors MUST read `### N.` in sequence from 1, and each anchor MUST hold an ordered list that starts at 1.

### 3. Numbered Do's and Don'ts (📜 Rule: `adr-numbered-dos-donts`)

1. The section MUST hold one `### Do's` heading and then one `### Don'ts` heading.
2. Each block MUST be an ordered list from 1, each item with a bold `**DO**` or `**DON'T**` prefix.

### 4. Rule markers (📜 Rule: `adr-rule-mentions`)

1. Each companion rule MUST appear once in Decision as `(📜 Rule: <id>)` and once in Do's and Don'ts as `(Decision N, 📜 Rule: <id>)`, with N the anchor that carries it.
2. A marker MUST name a rule that the companion `.rules.ts` declares.

## Do's and Don'ts

### Do's

1. **DO** write all six sections, in order. (Decision 1, 📜 Rule: `adr-required-sections`)
2. **DO** number Decision anchors `### 1.`, `### 2.` with an ordered list in each. (Decision 2, 📜 Rule: `adr-numbered-decision`)
3. **DO** put `### Do's` before `### Don'ts`, each list starting at 1. (Decision 3, 📜 Rule: `adr-numbered-dos-donts`)
4. **DO** mark each rule once in Decision and once in Do's and Don'ts. (Decision 4, 📜 Rule: `adr-rule-mentions`)

### Don'ts

1. **DON'T** use unordered bullets inside a Decision anchor. (Decision 2)
2. **DON'T** let the Don'ts list continue the numbers of the Do's list. (Decision 3)
3. **DON'T** keep a marker after you delete its rule. (Decision 4)

## Consequences

**Positive:**

1. **Same shape everywhere:** an agent reads any ADR the same way.
2. **Stable pointers:** `<ID> §N` resolves to one anchor.
3. **Rules and prose agree:** a missing or phantom marker fails the check.

**Negative:**

1. **Ceremony:** a small decision still carries six sections.

**Risks:**

1. **Empty sections pass.** The rule checks presence, not quality. **Mitigation:** review reads each section.

## Compliance and Enforcement

1. **Rules** (archgate, error): `adr-required-sections`, `adr-numbered-decision`, `adr-numbered-dos-donts`, `adr-rule-mentions`.
2. **Review:** section quality.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HADR-002 ADR Layout and Frontmatter](./HADR-002-adr-layout-and-frontmatter.md)
- [HADR-004 ADR Rules Files](./HADR-004-adr-rules-files.md)
- [HCODE-004 Pointer Markers](./HCODE-004-pointer-markers.md)
