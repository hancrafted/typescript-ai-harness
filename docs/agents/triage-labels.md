---
type: agent-doc
title: Triage labels
description: The label strings of this repo for the five triage roles the skills use.
---

# Triage labels

The skills name five triage roles. This table maps each role to the label string in the issue tracker of this repo. The CLI created these labels.

| Role in the skills | Label in our tracker | Meaning                                  |
| ------------------ | -------------------- | ---------------------------------------- |
| `needs-triage`     | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`       | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`  | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`  | `ready-for-human`    | Requires human implementation            |
| `wontfix`          | `wontfix`            | Will not be actioned                     |

When a skill names a role (for example "apply the AFK-ready triage label"), use the label string from this table.

The `wayfinder:*` labels belong to `/wayfinder` only; see `docs/agents/issue-tracker.md`.
