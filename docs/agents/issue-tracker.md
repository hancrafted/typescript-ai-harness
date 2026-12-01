---
type: agent-doc
title: Issue tracker on GitHub
description: Where the issues of this repo live, and the gh commands the skills use on them.
---

# Issue tracker: GitHub

The issues and specs of this repo are GitHub issues. Use the `gh` CLI for every operation. `gh` finds the repo from `git remote -v` when it runs inside a clone.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for a multi-line body.
- **Read an issue**: `gh issue view <number> --json number,title,body,labels,comments`.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments` with `--label` and `--state` filters.
- **Make an issue a sub-issue**: `gh issue create --parent <parent> ...`, or `gh issue edit <parent> --add-sub-issue <child>` later (`gh` 2.94+). Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Blocking**: GitHub's native issue dependencies. Add an edge with `gh issue create --blocked-by <n>,<n> ...` or `gh issue edit <child> --add-blocked-by <blocker>` (`gh` 2.94+). Older `gh`: `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the numeric database id from `gh api repos/<owner>/<repo>/issues/<n> --jq .id`. Without dependencies, put `Blocked by: #<n>, #<n>` at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Count open blockers**: `gh api repos/<owner>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by`. 0 means the ticket can start.
- **Comment on an issue**: `gh issue comment <number> --body "..."`.
- **Apply or remove labels**: `gh issue edit <number> --add-label "..."` or `--remove-label "..."`.
- **Close**: post the reason with `gh issue comment <number> --body "..."`, then `gh issue close <number>`.

File issues only into this repo. In a fork, `gh` can default to the upstream parent: before the first `gh issue create` of a session, check the target with `gh repo view --json nameWithOwner`.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs go through the same labels and states as issues, with the `gh pr` commands: `gh pr view`, `gh pr diff`, `gh pr comment`, `gh pr edit --add-label`, `gh pr close`. Issues and PRs share one number space: resolve a bare `#42` with `gh pr view 42`, then `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is one issue, and its **child** issues are the tickets.

- **Map**: one issue with the label `wayfinder:map`, holding the Notes, Decisions-so-far and Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: a sub-issue of the map, with one label `wayfinder:<type>` (`research`, `prototype`, `grilling` or `task`). The driving developer is the assignee once the ticket is claimed.
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: list the open children of the map, then drop each one with an open blocker or an assignee. The first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the first write of the session.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist and link) to Decisions-so-far on the map.
