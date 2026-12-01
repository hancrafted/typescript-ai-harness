---
type: agent-doc
title: Domain docs
description: Where the glossary and the decision records live, and how the engineering skills read and write them.
---

# Domain docs

How the engineering skills read and write the domain documentation of this repo. The layout is single-context: one `GLOSSARY.md` and one `docs/decision-records/` at the repo root.

## Two kinds of decision

| Name                | Lives in                 | Written by                                                  | Records                                                      |
| ------------------- | ------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------ |
| **ADR**             | `.archgate/adrs/`        | archgate (`archgate:adr-author`)                            | Binding coding rules, enforced by `archgate check`           |
| **Decision record** | `docs/decision-records/` | Engineering skills (`/domain-modeling`, `/grill-with-docs`) | The reason for one design decision that a later change reads |

<!-- harness:begin decision-records -->

When an engineering skill says "ADR" (record an ADR, ADR-FORMAT.md, `docs/adr/`), it means a **decision record**. Write it to `docs/decision-records/NNNN-slug.md`, never to `docs/adr/` and never into `.archgate/adrs/`. Every decision record opens with this frontmatter:

```md
---
type: decision-record
title: Short title of the decision
---
```

`GLOSSARY.md` keeps `type: glossary` in its frontmatter. When `/domain-modeling` creates or rewrites it, keep that line. `npm run check:docs` fails a decision record or a glossary without its frontmatter.

<!-- harness:end decision-records -->

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root.
- **`docs/decision-records/`**: the decision records that touch the area you work in.
- **`.archgate/adrs/`**: the binding ADRs. `archgate review-context` gives a short briefing.

If `GLOSSARY.md` or `docs/decision-records/` does not exist, **proceed silently**. `/domain-modeling` creates them when a term or a decision is resolved.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as `GLOSSARY.md` defines it, never a synonym it avoids. A concept the glossary lacks is a signal: you invent language the project does not use, or there is a real gap to note for `/domain-modeling`.

## Flag conflicts

When your output contradicts a decision record, say so and give the reason to reopen it:

> _Contradicts decision record 0007 (event-sourced orders), but worth reopening because…_

A conflict with an archgate ADR is a blocker. Change the code, or raise a new ADR for a human to approve.
