/**
 * The docs/agents templates the engineering skills read in place of an
 * interactive `setup-matt-pocock-skills` run. They are CLI-owned (rewritten on
 * every run) and hold nothing project-specific, so every Target gets the same
 * bytes. Each one carries `type: agent-doc` (the markdown-harness root config)
 * and is laid out so oxfmt leaves it as it is. `grilling-format.md` is drive's.
 */

const ISSUE_TRACKER = `---
type: agent-doc
title: Issue tracker on GitHub
description: Where the issues of this repo live, and the gh commands the skills use on them.
---

# Issue tracker: GitHub

The issues and specs of this repo are GitHub issues. Use the \`gh\` CLI for every operation. \`gh\` finds the repo from \`git remote -v\` when it runs inside a clone.

## Conventions

- **Create an issue**: \`gh issue create --title "..." --body "..."\`. Use a heredoc for a multi-line body.
- **Read an issue**: \`gh issue view <number> --json number,title,body,labels,comments\`.
- **List issues**: \`gh issue list --state open --json number,title,body,labels,comments\` with \`--label\` and \`--state\` filters.
- **Make an issue a sub-issue**: \`gh issue create --parent <parent> ...\`, or \`gh issue edit <parent> --add-sub-issue <child>\` later (\`gh\` 2.94+). Without sub-issues, put \`Part of #<parent>\` at the top of the child body.
- **Blocking**: GitHub's native issue dependencies. Add an edge with \`gh issue create --blocked-by <n>,<n> ...\` or \`gh issue edit <child> --add-blocked-by <blocker>\` (\`gh\` 2.94+). Older \`gh\`: \`gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>\`, where \`<blocker-db-id>\` is the numeric database id from \`gh api repos/<owner>/<repo>/issues/<n> --jq .id\`. Without dependencies, put \`Blocked by: #<n>, #<n>\` at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Count open blockers**: \`gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by\`. 0 means the ticket can start.
- **Comment on an issue**: \`gh issue comment <number> --body "..."\`.
- **Apply or remove labels**: \`gh issue edit <number> --add-label "..."\` or \`--remove-label "..."\`.
- **Close**: post the reason with \`gh issue comment <number> --body "..."\`, then \`gh issue close <number>\`.

File issues only into this repo. In a fork, \`gh\` can default to the upstream parent: before the first \`gh issue create\` of a session, check the target with \`gh repo view --json nameWithOwner\`.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to \`yes\` if this repo treats external PRs as feature requests; \`/triage\` reads this flag.)_

When set to \`yes\`, PRs go through the same labels and states as issues, with the \`gh pr\` commands: \`gh pr view\`, \`gh pr diff\`, \`gh pr comment\`, \`gh pr edit --add-label\`, \`gh pr close\`. Issues and PRs share one number space: resolve a bare \`#42\` with \`gh pr view 42\`, then \`gh issue view 42\`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by \`/wayfinder\`. The **map** is one issue, and its **child** issues are the tickets.

- **Map**: one issue with the label \`wayfinder:map\`, holding the Notes, Decisions-so-far and Fog body. \`gh issue create --label wayfinder:map\`.
- **Child ticket**: a sub-issue of the map, with one label \`wayfinder:<type>\` (\`research\`, \`prototype\`, \`grilling\` or \`task\`). The driving developer is the assignee once the ticket is claimed.
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: list the open children of the map, then drop each one with an open blocker or an assignee. The first in map order wins.
- **Claim**: \`gh issue edit <n> --add-assignee @me\`, the first write of the session.
- **Resolve**: \`gh issue comment <n> --body "<answer>"\`, then \`gh issue close <n>\`, then append a context pointer (gist and link) to Decisions-so-far on the map.
`;

const TRIAGE_LABELS = `---
type: agent-doc
title: Triage labels
description: The label strings of this repo for the five triage roles the skills use.
---

# Triage labels

The skills name five triage roles. This table maps each role to the label string in the issue tracker of this repo. The CLI created these labels.

| Role in the skills | Label in our tracker | Meaning                                  |
| ------------------ | -------------------- | ---------------------------------------- |
| \`needs-triage\`     | \`needs-triage\`       | Maintainer needs to evaluate this issue  |
| \`needs-info\`       | \`needs-info\`         | Waiting on reporter for more information |
| \`ready-for-agent\`  | \`ready-for-agent\`    | Fully specified, ready for an AFK agent  |
| \`ready-for-human\`  | \`ready-for-human\`    | Requires human implementation            |
| \`wontfix\`          | \`wontfix\`            | Will not be actioned                     |

When a skill names a role (for example "apply the AFK-ready triage label"), use the label string from this table.

The \`wayfinder:*\` labels belong to \`/wayfinder\` only; see \`docs/agents/issue-tracker.md\`.
`;

const DOMAIN = `---
type: agent-doc
title: Domain docs
description: Where the glossary and the decision records live, and how the engineering skills read and write them.
---

# Domain docs

How the engineering skills read and write the domain documentation of this repo. The layout is single-context: one \`GLOSSARY.md\` and one \`docs/decision-records/\` at the repo root.

## Two kinds of decision

| Name                | Lives in                 | Written by                                                  | Records                                                      |
| ------------------- | ------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------ |
| **ADR**             | \`.archgate/adrs/\`        | archgate (\`archgate:adr-author\`)                            | Binding coding rules, enforced by \`archgate check\`           |
| **Decision record** | \`docs/decision-records/\` | Engineering skills (\`/domain-modeling\`, \`/grill-with-docs\`) | The reason for one design decision that a later change reads |

<!-- harness:begin decision-records -->

When an engineering skill says "ADR" (record an ADR, ADR-FORMAT.md, \`docs/adr/\`), it means a **decision record**. Write it to \`docs/decision-records/NNNN-slug.md\`, never to \`docs/adr/\` and never into \`.archgate/adrs/\`. Every decision record opens with this frontmatter:

\`\`\`md
---
type: decision-record
title: Short title of the decision
---
\`\`\`

\`GLOSSARY.md\` keeps \`type: glossary\` in its frontmatter. When \`/domain-modeling\` creates or rewrites it, keep that line. \`npm run check:docs\` fails a decision record or a glossary without its frontmatter.

<!-- harness:end decision-records -->

## Before exploring, read these

- **\`GLOSSARY.md\`** at the repo root.
- **\`docs/decision-records/\`**: the decision records that touch the area you work in.
- **\`.archgate/adrs/\`**: the binding ADRs. \`archgate review-context\` gives a short briefing.

If \`GLOSSARY.md\` or \`docs/decision-records/\` does not exist, **proceed silently**. \`/domain-modeling\` creates them when a term or a decision is resolved.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as \`GLOSSARY.md\` defines it, never a synonym it avoids. A concept the glossary lacks is a signal: you invent language the project does not use, or there is a real gap to note for \`/domain-modeling\`.

## Flag conflicts

When your output contradicts a decision record, say so and give the reason to reopen it:

> _Contradicts decision record 0007 (event-sourced orders), but worth reopening because…_

A conflict with an archgate ADR is a blocker. Change the code, or raise a new ADR for a human to approve.
`;

const GRILLING_VOICE = `---
type: agent-doc
title: Voice grilling
description: How a grilling session runs when the user speaks instead of types.
---

# Voice grilling

How to run a grilling session (\`/grilling\`, \`/grill-with-docs\`, \`/wayfinder\`) when the user dictates. It keeps the design tree and the frontier of the grilling skill and replaces the round format.

## When this applies

Only when the user asks for a grilling session **and** speaks. When the user types, use \`docs/agents/grilling-format.md\`. This doc replaces the round shape of that format for voice; its classification of questions stays.

## The channel

The user listens and cannot read, scroll back or type. Every rule below follows from that. Facts in the repo and on the web are your job: look them up. When something in the repo has two readings, name both and proceed on the one the context implies.

## Calibrate once

Ask three short questions first, as one batch, in this order:

1. **Abstraction level**: high-level architecture, or a concrete engineering decision?
2. **Target artefact**: what does this session produce?
3. **Time available**: roughly how long?

The abstraction level sets the question density; the time sets how much of the tree to attempt. Read back what the opening prompt already answered and ask only for the gaps.

## One question at a time

Keep the frontier as private bookkeeping. Speak only a question whose answer changes a contract, an ADR or a decision record, or what a future agent session does. Decide the rest yourself and carry each one to the handoff.

Ask one question, give your recommended answer, then stop. When a decision lands, state the position in one sentence: "that settles the config shape, three still open, next is naming."

Pick the next question in this order:

1. The most consequential question, so a session cut short loses the cheap end.
2. On a tie, the question that unblocks the most others.
3. Defer a question that needs a fact nobody has to hand, and say so.

## Advancing

Advance only when the user says **"let's move on."** A single word like "next" is easy to mis-transcribe; three words do not appear by accident. Keep the phrase whole for that reason.

While a question is open, acknowledge briefly ("mm", "right") and wait. Thinking aloud sounds the same as being finished, so an early advance is the failure this guards against. A read-back of a decision that seems to have landed is allowed; it ends in silence, not in a question.

## Vocabulary

Use the terms of \`GLOSSARY.md\` silently. Raise a word the glossary avoids only when the user repeats it, because then the glossary entry may be wrong. Note new terms for the handoff.

## The handoff

The deliverable is a handoff prompt the user pastes into a new agent session. It has three parts:

1. **Settled decisions**, each with its reason. Tag each decision you took without asking _agent-decided_, so the user can contest it.
2. **Open questions**, marked open.
3. **The next action**: files to change, issues to file.

State each premise the design rests on, so a later reader can reject it. When time runs out, write the handoff with what exists and mark the unfinished tree as unfinished. Act on the outcome only after the user confirms it.
`;

/** The docs/agents files, by Target path. */
export const AGENT_DOCS: Record<string, string> = {
  'docs/agents/issue-tracker.md': ISSUE_TRACKER,
  'docs/agents/triage-labels.md': TRIAGE_LABELS,
  'docs/agents/domain.md': DOMAIN,
  'docs/agents/grilling-voice.md': GRILLING_VOICE,
};
