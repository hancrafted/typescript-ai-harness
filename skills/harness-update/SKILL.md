---
name: harness-update
description: Move an existing project onto the current typescript-ai-harness — a 0.1.x harness with ESLint and Prettier, an older 0.2.x harness, or a project the setup CLI refused as brownfield. Renders the greenfield harness, compares it with the project, merges it in, and ends with `npm run verify` green. Use when the user wants to update or upgrade the harness, adopt it in an existing repo, or the CLI stopped with "Found an existing harness or toolchain". Also use after editing `zoneGlobs` in `harness.config.json`, to regenerate the fallow config.
metadata:
  version: 0.2.0
---

You move a project onto the harness by hand-merging a **render**: the greenfield harness of this skill's version, generated for this project's facts. The CLI never migrates a project; you do, with judgement. The project keeps its own content: user ADRs, text outside `harness:begin`/`harness:end` markers, and every `harness.config.json` value.

Work the steps in order. Run every command from the project root.

## 1. Prepare

1. Check the project: npm (a `package-lock.json`, no other lockfile), Node `>=24 <25 || >=26`, a GitHub remote or none. Anything else is unsupported: stop and tell the user.
2. Start from a clean tree on a new branch, `harness-update/0.2.0`.

**Done when:** `git status` is clean on the new branch.

## 2. Render

1. Choose the ADR packs. Pass `--packs hmod` when the project has `HMOD-*` ADRs or a `src/packages/` folder, or the user asks for the HMOD module structure.
2. Render into a new folder outside the project (`<render>`):

   ```bash
   npx --yes @hancrafted/typescript-ai-harness@0.2.0 render <render> [--packs hmod]
   ```

   In the typescript-ai-harness repo itself, the version is not published yet: run `npx tsx bin/typescript-ai-harness.mjs render <render>` instead.

3. Read `<render>/report.json`. It holds the greenfield files in `<render>/target/`, how the harness owns each one (`files[].owner`), the `scripts`, `devDependencies`, `commands`, `labels`, the project's `existing` harness parts, its `retiredAdrs`, and `notices` (for example why TypeScript 6 stays).

**Done when:** you have a checklist with one line per `files` entry, plus one line each for scripts, dependencies, commands, labels and retired ADRs.

## 3. Remove the retired toolchain

When the project has ESLint, Prettier, a 0.1.x harness or no `.archgate/harness-bundle.json`, work through [references/legacy.md](references/legacy.md) first.

**Done when:** `git grep -niE "eslint|prettier"` shows only hits you chose to keep, and each one has a reason.

## 4. Merge the files

Handle every `files` entry by its owner. Compare the project file with `<render>/target/<path>` before you write.

| Owner     | What to do in the project                                                                                                                                                                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tool`    | Replace the file with the rendered one. When the project changed it on purpose (an extra ignore, an oxlint override with its reason, an extra CI step), put that change back on top and note it as a **delta** for the commit. |
| `seeded`  | Keep the project's file. Create it from the render only when it is absent. For `harness.config.json`, add the keys the render has and the project lacks, with the rendered defaults; change no existing value.                 |
| `block`   | Copy the text between the markers (`marker` `html` is `<!-- harness:begin -->`, `hash` is `# harness:begin`; `block` names it). Replace the project's block, or add the block when it has none. Leave all other text as is.    |
| `merged`  | Deep-merge the entry's `patch` (not the rendered file) into the project's JSON: objects key by key, arrays as a union (project entries first), scalars from the patch. Keys the patch does not name stay.                      |
| `lines`   | Append each rendered line the project file lacks.                                                                                                                                                                              |
| `symlink` | Create a real relative symlink to `target` (`ln -s <target> <path>`; Windows needs Developer Mode). A copied file breaks archgate's symlink rule.                                                                              |

Then:

1. `package.json`: set every script in `scripts`; keep the project's other scripts.
2. `.husky/pre-commit` and `.husky/pre-push` are `tool`: keep the project's own extra lines, and delete lines the new hooks replace (`npm run verify`, `npm run verify:commit`, `npx lint-staged`).
3. `skills-lock.json`: for each skill in the rendered lock, take the rendered entry; keep the project's other skills.
4. Delete each file in `retiredAdrs` from `.archgate/adrs/`, and its lowercase `.md` link in `.claude/rules/`. Repoint every reference to a retired ID (`decision:` pointers, doc links) to the ADR that replaces it.
5. Bring each user ADR in `.archgate/adrs/` into the HADR shape (frontmatter `type: adr`, `id`, `title`, a registered `domain`; the body sections of HADR-003). Change its form, never its decision. A user ADR that holds a reserved prefix (`HADR`, `HCODE`, `HDEP`, `HTEST`, `HMOD`) gets a new ID in a project domain.

**Done when:** every checklist line from step 2 is ticked and `git diff --stat` shows no file you did not mean to touch.

## 5. Install and run

1. `.npmrc` must hold the harness block (`save-prefix=~`) before this step.
2. Install every entry of `devDependencies` in one call: `npm install --save-dev <entries>`. Then make every range in `package.json` `~` or exact (HDEP-002) and run `npm install` again. In the typescript-ai-harness repo itself, leave out `@hancrafted/typescript-ai-harness` and point the `typescript-ai-harness` calls in scripts, hooks and workflows at the repo's own `bin/typescript-ai-harness.mjs`.
3. Run each `commands` entry in order. `(normalize CRLF to LF below <dir>)` means: rewrite CRLF line endings to LF in the text files below `<dir>`. drive's setup edits `.claude/settings.json` and `check:docs`; keep its changes.
4. Create the missing `labels` with `gh label create <name> --color <color> --description "<description>"`. Without `gh` access, give the commands to the user.

**Done when:** every command exits 0 and `npm ls --depth=0` reports no problem.

## 6. Verify and settle findings

Run `npm run verify`. The new ADRs and tools will flag existing code. Settle every finding, one of two ways:

- **Fix** it when the fix is local and safe: `npm run format`, `npx oxlint --fix`, a rename, a moved test, a deleted suppression directive.
- **Record** it when the fix needs design or touches much of the codebase: an `adrExemptions` glob in `harness.config.json` (`"<ADR-ID>": ["glob"]`, only for ADRs whose Compliance section names `adrExemptions`), or an override behind a glob with its reason in the tool config. List each record for the commit body and as a follow-up issue.

A boundary finding from `npm run boundaries` is settled in `zoneGlobs` of `harness.config.json`. After every `zoneGlobs` edit, render again into a new folder and copy `.fallowrc.json` (and, with HMOD, `.fallowrc.classifiers.json` and `harness-hmod.rulepack.json`) from the new render: fallow does not read `zoneGlobs` itself.

**Done when:** `npm run verify` exits 0.

## 7. Finish

1. Delete `<render>`.
2. Commit with the `commit` skill, in atomic commits: the toolchain removal, the harness files, the settled findings. The bodies list every delta, every recorded finding and every notice.
3. Report to the user: the version moved to, the deltas, the recorded findings with their follow-up issues, and anything you could not settle.

**Done when:** the tree is clean and `npm run verify` is green on the last commit.
